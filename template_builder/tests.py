"""Comprehensive automated tests for Webloom AI Web Studio."""
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch
import zipfile

from django.test import Client, SimpleTestCase, override_settings

from template_builder import gemini_service, prompts, validation, views

BASE_DIR = Path(__file__).resolve().parent.parent
TEMPLATE_PATH = BASE_DIR / "templates" / "index.html"
STATIC_CSS_PATH = BASE_DIR / "static" / "css" / "studio.css"
STATIC_JS_DIR = BASE_DIR / "static" / "js"
ENV_EXAMPLE_PATH = BASE_DIR / ".env.example"

VALID_HTML_INDEX = (
    "<!DOCTYPE html><html><head><title>Kova Roasters — Coffee</title>"
    '<script src="https://cdn.tailwindcss.com"></script>'
    "<style>.brand-ring { border-radius: 9999px; }</style></head>"
    '<body class="bg-slate-50 text-slate-900"><header class="flex items-center justify-between p-4">'
    '<a href="index.html" class="font-semibold">Kova Roasters</a>'
    '<a href="about.html" class="text-indigo-600">About</a></header>'
    '<main class="max-w-4xl mx-auto p-6"><h1 class="text-[clamp(2rem,5vw,4rem)] font-bold">Welcome</h1>'
    '<img src="assets/logo.png" alt="Logo" class="h-9 w-9 rounded-full object-cover" />'
    "<script>console.log('ready');</script></main></body></html>"
)
VALID_HTML_ABOUT = (
    "<!DOCTYPE html><html><head><title>About — Kova Roasters</title>"
    '<script src="https://cdn.tailwindcss.com"></script></head>'
    '<body class="bg-white text-slate-900"><main class="p-6 md:grid md:grid-cols-2 gap-6">'
    '<h1 class="text-3xl font-bold">About Us</h1><p>Our story</p></main></body></html>'
)
INCOMPLETE_HTML = (
    "<!DOCTYPE html><html><head><title>Broken</title></head>"
    "<body><main><h1>Cut off mid-page"
)
TEST_HOSTS = ["127.0.0.1", "localhost", "testserver"]


def _read_js(name: str) -> str:
    return (STATIC_JS_DIR / name).read_text(encoding="utf-8")


def _run_node(code: str) -> str:
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
        tmp.write(code)
        tmp_path = tmp.name
    try:
        proc = subprocess.run(["node", tmp_path], capture_output=True, text=True, timeout=15, check=False)
        if proc.returncode != 0:
            raise AssertionError(f"Node failed (rc={proc.returncode}):\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}")
        return proc.stdout.strip()
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


def _extract_js_function(source: str, func_name: str) -> str:
    idx = source.find(f"function {func_name}(")
    if idx < 0:
        raise AssertionError(f"Function {func_name} not found")
    brace_start = source.find("{", idx)
    depth = 0
    in_str = None
    i = brace_start
    while i < len(source):
        ch = source[i]
        if in_str:
            if ch == "\\" and i + 1 < len(source):
                i += 2
                continue
            if ch == in_str:
                in_str = None
        else:
            if ch in ("'", '"', "`"):
                in_str = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return source[idx : i + 1]
        i += 1
    raise AssertionError(f"Unbalanced braces in {func_name}")


def _extract_inspector_runtime_js(inspector_js: str) -> str:
    marker = '<script id="webloom-inspector-script" data-webloom-ui="true">'
    idx = inspector_js.find(marker)
    if idx < 0:
        raise AssertionError("webloom-inspector-script marker not found")
    start = idx + len(marker)
    end = inspector_js.find("<\\/script>", start)
    raw = inspector_js[start:end].replace("\\\\", "\\").replace("\\`", "`")
    return re.sub(r"\$\{[^}]+\}", "''", raw)


class WebloomTestSuite(SimpleTestCase):
    """Covers architecture, parsing, validation, editing, regen, images, errors, rate limit, security, export & docs."""

    def setUp(self):
        super().setUp()
        views._reset_rate_limit_state()
        self.template_html = TEMPLATE_PATH.read_text(encoding="utf-8")
        self.config_js = _read_js("config.js")
        self.export_js = _read_js("export.js")
        self.storage_js = _read_js("storage.js")
        self.inspector_js = _read_js("inspector.js")
        self.studio_js = _read_js("studio.js")

    # ------------------------------------------------------------------
    # 1. Code architecture & static split
    # ------------------------------------------------------------------
    def test_1_architecture_split_and_js_syntax(self):
        # Modular backend files exist
        for mod in ("prompts.py", "validation.py", "gemini_service.py", "views.py"):
            self.assertTrue((BASE_DIR / "template_builder" / mod).is_file())

        # Modular frontend files exist and are referenced in templates/index.html
        self.assertTrue(STATIC_CSS_PATH.is_file())
        self.assertIn("{% load static %}", self.template_html)
        self.assertIn("css/studio.css", self.template_html)
        for js_name in ("config.js", "export.js", "storage.js", "inspector.js", "studio.js"):
            self.assertTrue((STATIC_JS_DIR / js_name).is_file())
            self.assertIn(f"js/{js_name}", self.template_html)

        # No giant inline <style> left in index.html
        self.assertNotIn("<style>", self.template_html)

        # All JS files + generated iframe inspector script pass node --check
        for js_name in ("config.js", "export.js", "storage.js", "inspector.js", "studio.js"):
            proc = subprocess.run(["node", "--check", str(STATIC_JS_DIR / js_name)], capture_output=True, text=True, timeout=15)
            self.assertEqual(proc.returncode, 0, msg=f"{js_name}: {proc.stderr}")

        insp_runtime = _extract_inspector_runtime_js(self.inspector_js)
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write(insp_runtime)
            tmp_path = tmp.name
        try:
            proc = subprocess.run(["node", "--check", tmp_path], capture_output=True, text=True, timeout=15)
            self.assertEqual(proc.returncode, 0, msg=f"inspector runtime: {proc.stderr}")
        finally:
            os.unlink(tmp_path)

        # Page renders cleanly via Django client (index + health)
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key"):
            c = Client()
            r_idx = c.get("/")
            self.assertEqual(r_idx.status_code, 200)
            self.assertIn(b"/static/css/studio.css", r_idx.content)
            self.assertIn(b"/static/js/studio.js", r_idx.content)
            r_hp = c.get("/api/health/")
            self.assertEqual(r_hp.status_code, 200)
            self.assertTrue(r_hp.json()["ok"])

    # ------------------------------------------------------------------
    # 2. UI/UX example prompts & Reset confirmation
    # ------------------------------------------------------------------
    def test_2_example_prompts_and_reset_confirmation(self):
        # Required example prompt categories present in both HTML cards and PRESETS
        for key in ("portfolio", "cafe", "restaurant", "saas", "ecommerce", "multipage_cafe"):
            self.assertIn(f'data-preset="{key}"', self.template_html)
            self.assertIn(f"{key}:", self.config_js)

        # Reset requires confirmation modal
        for marker in ('id="reset-confirm-modal"', 'id="btn-cancel-reset"', 'id="btn-confirm-reset"'):
            self.assertIn(marker, self.template_html)
        self.assertIn('btnClearHistory.addEventListener("click", openResetConfirmModal);', self.studio_js)
        self.assertIn('btnConfirmReset.addEventListener("click", performProjectReset);', self.studio_js)
        self.assertIn("closeResetConfirmModal()", self.studio_js)

        open_fn = _extract_js_function(self.studio_js, "openResetConfirmModal")
        close_fn = _extract_js_function(self.studio_js, "closeResetConfirmModal")
        perform_fn = _extract_js_function(self.studio_js, "performProjectReset")
        out = _run_node(
            f"""
            function cls(init=[]) {{ const s = new Set(init); return {{ add:(...x)=>x.forEach(a=>s.add(a)), remove:(...x)=>x.forEach(a=>s.delete(a)), contains:a=>s.has(a) }}; }}
            const p = {{ name:"Kova", files:{{"index.html":"<html/>"}}, history:[{{id:"v1"}}], activeFile:"index.html", openTabs:["index.html"], activeHistoryId:"v1" }};
            const resetConfirmModal = {{ classList: cls(["hidden"]) }};
            const resetConfirmProjectName = {{ textContent:"" }};
            const resetConfirmDetail = {{ textContent:"" }};
            const btnCancelReset = {{ focused:false, focus(){{ this.focused=true; }} }};
            const getActiveProject = () => p;
            const sortedFileKeys = (f) => Object.keys(f||{{}});
            let saved=0, rendered=0;
            const saveProjects = () => saved++;
            const clearSelection = () => {{}};
            const renderActiveProject = () => rendered++;
            const showToast = () => {{}};
            const captureModalTrigger = () => {{}};
            const restoreModalFocus = () => {{}};
            {open_fn}
            {close_fn}
            {perform_fn}
            openResetConfirmModal();
            if (Object.keys(p.files).length !== 1) throw new Error("Cleared before confirm");
            closeResetConfirmModal();
            if (Object.keys(p.files).length !== 1 || saved !== 0) throw new Error("Modified on cancel");
            openResetConfirmModal();
            performProjectReset();
            if (Object.keys(p.files).length !== 0 || saved !== 1 || rendered !== 1) throw new Error("Did not reset on confirm");
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")

    # ------------------------------------------------------------------
    # 3. AI response parsing & strict validation (all-or-nothing)
    # ------------------------------------------------------------------
    def test_3_ai_response_parsing_and_incomplete_rejection(self):
        # Single file with markdown fence + brand name extraction
        raw_single = f"===PROJECT_NAME: Saffron Table===\n===FILE: index.html===\n```html\n{VALID_HTML_INDEX}\n```\n===END_FILE==="
        parsed = validation.parse_multi_file_response(raw_single)
        self.assertEqual(list(parsed.keys()), ["index.html"])
        self.assertEqual(validation.extract_project_name(raw_single, parsed), "Saffron Table")
        self.assertNotIn("```", parsed["index.html"])

        # Multi-page valid response
        raw_multi = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{VALID_HTML_ABOUT}\n===END_FILE==="
        )
        parsed_multi = validation.parse_multi_file_response(raw_multi)
        self.assertEqual(set(parsed_multi.keys()), {"index.html", "about.html"})

        # Partial multi-file response: valid first file + incomplete second -> reject WHOLE response
        raw_partial = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{INCOMPLETE_HTML}\n"
        )
        self.assertEqual(validation.parse_multi_file_response(raw_partial), {})

        # Missing ===END_FILE=== even when </html> closes
        raw_no_end = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{VALID_HTML_ABOUT}\n"
        )
        self.assertEqual(validation.parse_multi_file_response(raw_no_end), {})

        # Unclosed <script>, <style>, HTML comment, and empty <body> all rejected
        self.assertFalse(validation.is_complete_html("<!DOCTYPE html><html><body><p>Hi</p><script>var x=1;</body></html>"))
        self.assertFalse(validation.is_complete_html("<!DOCTYPE html><html><head><style>body{color:red}</head><body><p>Hi</p></body></html>"))
        self.assertFalse(validation.is_complete_html("<!DOCTYPE html><html><body><p>Hi</p><!-- unclosed</body></html>"))
        self.assertFalse(validation.is_complete_html("<!DOCTYPE html><html><head><title>Empty Body</title></head><body>   </body></html>"))

        # Client-side validateHtmlClient enforces same strict rules
        val_fn = _extract_js_function(self.studio_js, "validateHtmlClient")
        out = _run_node(
            f"""
            {val_fn}
            if (!validateHtmlClient({json.dumps(VALID_HTML_INDEX)})) throw new Error("Rejected valid HTML");
            if (validateHtmlClient({json.dumps(INCOMPLETE_HTML)})) throw new Error("Accepted incomplete HTML");
            if (validateHtmlClient("<!DOCTYPE html><html><body><p>Hi</p><script>x=1;</body></html>")) throw new Error("Accepted unclosed script");
            if (validateHtmlClient("<!DOCTYPE html><html><head><style>a{{}}</head><body><p>Hi</p></body></html>")) throw new Error("Accepted unclosed style");
            if (validateHtmlClient("<!DOCTYPE html><html><body><p>Hi</p><!-- open</body></html>")) throw new Error("Accepted unclosed comment");
            if (validateHtmlClient("<!DOCTYPE html><html><head><title>Empty</title></head><body>  </body></html>")) throw new Error("Accepted empty body");
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")

        # Truncated finish_reason MAX_TOKENS returns HTTP 502 with no files
        mock_resp = MagicMock()
        mock_cand = MagicMock()
        mock_cand.finish_reason = "MAX_TOKENS"
        mock_resp.candidates = [mock_cand]
        mock_resp.text = f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE==="
        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = mock_resp

        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            with patch.object(views.genai, "Client", return_value=mock_client):
                r = Client().post("/api/generate/", data=json.dumps({"prompt": "Build site", "mode": "generate"}), content_type="application/json")
        self.assertEqual(r.status_code, 502)
        self.assertNotIn("files", r.json())
        self.assertTrue(r.json().get("retryable"))

        # Partial multi-file via API returns 502 and no files
        mock_resp2 = MagicMock()
        mock_resp2.candidates = []
        mock_resp2.text = raw_partial
        mock_client.models.generate_content.return_value = mock_resp2
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            with patch.object(views.genai, "Client", return_value=mock_client):
                r2 = Client().post("/api/generate/", data=json.dumps({"prompt": "Build 2 pages", "mode": "generate"}), content_type="application/json")
        self.assertEqual(r2.status_code, 502)
        self.assertNotIn("files", r2.json())

    # ------------------------------------------------------------------
    # 4. Follow-up editing & targeted edits + no invented business facts
    # ------------------------------------------------------------------
    def test_4_followup_editing_and_placeholder_rules(self):
        # All 3 prompts forbid inventing ratings, reviews, prices, hours
        for name, instr in (
            ("GENERATE", prompts.GENERATE_SYSTEM_INSTRUCTION),
            ("EDIT", prompts.EDIT_SYSTEM_INSTRUCTION),
            ("TARGETED", prompts.TARGETED_EDIT_SYSTEM_INSTRUCTION),
        ):
            low = instr.lower()
            for word in ("never invent", "ratings", "reviews", "prices", "hours", "placeholder"):
                self.assertIn(word, low, msg=f"{name} missing {word}")

        # Edit mode merges only returned files, preserving untouched pages verbatim
        mock_resp = MagicMock()
        mock_resp.candidates = []
        updated_index = VALID_HTML_INDEX.replace("Welcome", "Updated Welcome")
        mock_resp.text = f"===FILE: index.html===\n{updated_index}\n===END_FILE==="
        mock_client = MagicMock()
        captured = {}

        def _capture(model, contents, config):
            captured["contents"] = contents
            captured["system_instruction"] = config.system_instruction
            return mock_resp

        mock_client.models.generate_content.side_effect = _capture

        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            with patch.object(views.genai, "Client", return_value=mock_client):
                r = Client().post(
                    "/api/generate/",
                    data=json.dumps({
                        "prompt": "Update hero headline",
                        "mode": "edit",
                        "active_file": "index.html",
                        "files": [
                            {"path": "index.html", "content": VALID_HTML_INDEX},
                            {"path": "about.html", "content": VALID_HTML_ABOUT},
                        ],
                    }),
                    content_type="application/json",
                )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        files_map = {f["path"]: f["content"] for f in body["files"]}
        self.assertIn("Updated Welcome", files_map["index.html"])
        self.assertEqual(files_map["about.html"], VALID_HTML_ABOUT)
        self.assertEqual(body["updated_files"], ["index.html"])
        self.assertEqual(captured["system_instruction"], prompts.EDIT_SYSTEM_INSTRUCTION)

        # Targeted edit uses TARGETED_EDIT_SYSTEM_INSTRUCTION
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            with patch.object(views.genai, "Client", return_value=mock_client):
                r_tgt = Client().post(
                    "/api/generate/",
                    data=json.dumps({
                        "prompt": "Make heading larger",
                        "mode": "edit",
                        "active_file": "index.html",
                        "files": [{"path": "index.html", "content": VALID_HTML_INDEX}],
                        "selected_element": {
                            "selection_mode": "element",
                            "tag": "h1",
                            "label": "<h1>",
                            "selector": "main > h1",
                            "outer_html": "<h1>Welcome</h1>",
                        },
                    }),
                    content_type="application/json",
                )
        self.assertEqual(r_tgt.status_code, 200)
        self.assertEqual(captured["system_instruction"], prompts.TARGETED_EDIT_SYSTEM_INSTRUCTION)
        self.assertIn("SELECTED TARGET", captured["contents"])

    # ------------------------------------------------------------------
    # 5. Inline text edit preserves icons/tags & matches textContent
    # ------------------------------------------------------------------
    def test_5_inline_text_edit_preserves_icons_and_uses_textcontent(self):
        start = "/* ---- Direct inline text editing"
        end = "function refreshLocked()"
        iframe_block = self.inspector_js.split(start, 1)[1].split(end, 1)[0]
        self.assertNotIn("innerText", iframe_block)

        norm_fn = _extract_js_function(self.studio_js, "normalizeTextContent")
        collect_fn = _extract_js_function(self.studio_js, "collectEditableTextNodesInDoc")
        space_fn = _extract_js_function(self.studio_js, "applyPreserveBoundarySpace")
        apply_fn = _extract_js_function(self.studio_js, "applyDirectTextEdit")
        self.assertNotIn("innerText", apply_fn)

        out = _run_node(
            f"""
            const NodeFilter = {{ SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 }};
            const mkText = (v, p) => ({{ nodeType: 3, nodeValue: v, parentElement: p, get textContent() {{ return this.nodeValue; }} }});
            const mkEl = (tag, attrs={{}}, kids=[]) => {{
              const el = {{
                nodeType: 1, tagName: tag.toUpperCase(), attrs, childNodes: [], parentElement: null,
                get children() {{ return this.childNodes.filter(c => c.nodeType === 1); }},
                get textContent() {{ return this.childNodes.map(c => c.textContent).join(""); }},
                set textContent(v) {{ this.childNodes = [mkText(String(v), this)]; }},
                closest(sel) {{ let c=this; while(c) {{ if(c.tagName && c.tagName.toLowerCase()===sel) return c; c=c.parentElement; }} return null; }},
                outerHTML() {{
                  const as = Object.entries(this.attrs).map(([k,v])=>` ${{k}}="${{v}}"`).join("");
                  return `<${{this.tagName.toLowerCase()}}${{as}}>` + this.childNodes.map(c=>c.nodeType===3?c.nodeValue:c.outerHTML()).join("") + `</${{this.tagName.toLowerCase()}}>`;
                }}
              }};
              kids.forEach(k=>{{ k.parentElement=el; el.childNodes.push(k); }});
              return el;
            }};
            const btn = mkEl("button", {{ id:"cta" }}, [
              mkEl("svg", {{ class:"ico" }}, [mkEl("path", {{ d:"M0 0" }})]),
              mkText(" Start free ", null),
              mkEl("span", {{ class:"tag" }}, [mkText("New", null)]),
            ]);
            Object.defineProperty(btn, "innerText", {{ get() {{ return "WRONG"; }} }});
            const doc = {{
              querySelectorAll: (s) => s==="button" ? [btn] : [],
              createTreeWalker: (root, _w, filter) => {{
                const flat = [];
                (function walk(n) {{ for (const c of n.childNodes||[]) {{ if(c.nodeType===3) {{ if(filter.acceptNode(c)===1) flat.push(c); }} else walk(c); }} }})(root);
                let i=-1; return {{ nextNode: () => (++i < flat.length ? flat[i] : null) }};
              }}
            }};
            class DOMParser {{ parseFromString() {{ return doc; }} }}
            const p = {{ files:{{"index.html":"<b/>"}}, activeFile:"index.html", history:[], activeHistoryId:null }};
            const getActiveProject = () => p;
            const stripAnyWeBloomArtifacts = () => {{}};
            const serializeDocWithDoctype = () => btn.outerHTML();
            const uid = (x) => x + "_1";
            const saveProjects = () => {{}};
            const renderCodeLines = () => {{}};
            const codeStats = {{ textContent:"" }};
            const renderHistory = () => {{}};
            const renderProjectsRail = () => {{}};
            const showToast = () => {{}};
            {norm_fn}
            {collect_fn}
            {space_fn}
            {apply_fn}
            applyDirectTextEdit({{
              tag:"button", tag_index:0, original_text:"Start free New", new_text:"Book now New",
              node_edits:[{{ node_index:0, original_node_text:" Start free ", new_node_text:"Book now" }}],
            }});
            const html = p.files["index.html"];
            if (!html.includes('<svg class="ico"><path d="M0 0"></path></svg>')) throw new Error("Lost SVG");
            if (!html.includes('<span class="tag">New</span>')) throw new Error("Lost span");
            if (!html.includes(" Book now ")) throw new Error("Text node not updated");
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")

    # ------------------------------------------------------------------
    # 6. Regeneration & Retry + Image Preservation
    # ------------------------------------------------------------------
    def test_6_regeneration_retry_and_image_preservation(self):
        # Base64 images stripped before AI call and restored after
        raw_uri = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk"
        html_with_b64 = VALID_HTML_INDEX.replace("assets/logo.png", raw_uri)
        cleaned, restored_map = validation.strip_data_uri_images({"index.html": html_with_b64})
        self.assertNotIn("base64,", cleaned["index.html"])
        restored = validation.restore_data_uri_images(cleaned, restored_map)
        self.assertIn(raw_uri, restored["index.html"])

        # Metadata-only attached_images forwarded to Gemini (no raw bytes/dataUrl)
        captured = {}

        def _cap(model, contents, config):
            captured["contents"] = contents
            r = MagicMock()
            r.candidates = []
            r.text = f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE==="
            return r

        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = _cap
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            with patch.object(views.genai, "Client", return_value=mock_client):
                resp = Client().post(
                    "/api/generate/",
                    data=json.dumps({
                        "prompt": "Build cafe site with logo",
                        "mode": "generate",
                        "attached_images": [
                            {"path": "assets/logo.png", "role": "logo", "name": "logo.png", "width": 256, "height": 256, "dataUrl": "data:image/png;base64,SECRET_BYTES"}
                        ],
                    }),
                    content_type="application/json",
                )
        self.assertEqual(resp.status_code, 200)
        self.assertIn('src="assets/logo.png"', captured["contents"])
        self.assertNotIn("SECRET_BYTES", captured["contents"])

        # Regenerate keeps attached images and reapplies later edits
        clone_fn = _extract_js_function(self.studio_js, "cloneAttachmentMeta")
        regen_fn = _extract_js_function(self.studio_js, "buildRegenerateRequest")
        out = _run_node(
            f"""
            const composerInput = {{ value:"" }};
            const promptAttachments = [{{ path:"assets/pending.webp", role:"photo", name:"pending.webp", width:600, height:400, dataUrl:"data:image/webp;base64,NOPE" }}];
            const projectImages = {{ p1:[{{ path:"assets/hero.jpg", role:"photo", name:"hero.jpg", width:1200, height:800 }}] }};
            const proj = {{
              id:"p1", activeHistoryId:"v4",
              history:[
                {{ id:"v1", kind:"generate", prompt:"Build cafe", attachedImages:[{{ path:"assets/logo.png", role:"logo", name:"logo.png", width:256, height:256 }}] }},
                {{ id:"v2", kind:"edit", prompt:"Use dark theme" }},
                {{ id:"v3", kind:"targeted", targetLabel:"<header>", prompt:"Make sticky" }},
                {{ id:"v4", kind:"image", targetLabel:"assets/hero.jpg", prompt:"Replaced image" }},
              ]
            }};
            {clone_fn}
            {regen_fn}
            const res = buildRegenerateRequest(proj);
            if (!res.prompt.includes("Build cafe") || !res.prompt.includes("Use dark theme") || !res.prompt.includes("Make sticky")) throw new Error("Missing edits");
            const paths = res.attachedImages.map(a => a.path);
            if (!paths.includes("assets/logo.png") || !paths.includes("assets/hero.jpg") || !paths.includes("assets/pending.webp")) throw new Error("Missing image meta");
            if (JSON.stringify(res.attachedImages).includes("data:image")) throw new Error("Leaked dataUrl");
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")
        self.assertIn("attachedImages: cloneAttachmentMeta(errorRetryTask.attachedImages),", self.studio_js)

    # ------------------------------------------------------------------
    # 7. API Error Handling
    # ------------------------------------------------------------------
    def test_7_api_error_handling(self):
        # Friendly mapping for common Gemini errors
        class FakeAPIError(Exception):
            def __init__(self, code, message):
                super().__init__(message)
                self.code = code
                self.message = message

        for code, msg, exp_status, exp_retry in (
            (403, "API_KEY_INVALID", 403, False),
            (429, "RESOURCE_EXHAUSTED quota", 429, True),
            (404, "model not found", 404, False),
            (503, "Service overloaded", 503, True),
            (504, "Request timed out", 504, True),
            (400, "token limit exceeded", 400, True),
        ):
            _, detail, status, retryable = gemini_service.friendly_gemini_error(FakeAPIError(code, msg))
            self.assertEqual(status, exp_status)
            self.assertEqual(retryable, exp_retry)
            self.assertNotIn("API_KEY_INVALID", detail)

        # Endpoint edge cases
        c = Client()
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="", GENERATE_RATE_LIMIT_MAX=50):
            r_get = c.get("/api/generate/")
            self.assertEqual(r_get.status_code, 405)
            r_nokey = c.post("/api/generate/", data="{}", content_type="application/json")
            self.assertEqual(r_nokey.status_code, 500)

        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="test-key", GENERATE_RATE_LIMIT_MAX=50):
            r_badjson = c.post("/api/generate/", data="{bad", content_type="application/json")
            self.assertEqual(r_badjson.status_code, 400)
            r_empty = c.post("/api/generate/", data=json.dumps({"prompt": ""}), content_type="application/json")
            self.assertEqual(r_empty.status_code, 400)
            r_mode = c.post("/api/generate/", data=json.dumps({"prompt": "hi", "mode": "bogus"}), content_type="application/json")
            self.assertEqual(r_mode.status_code, 400)

            mock_client = MagicMock()
            mock_client.models.generate_content.side_effect = TimeoutError("timed out")
            with patch.object(views.genai, "Client", return_value=mock_client):
                r_timeout = c.post("/api/generate/", data=json.dumps({"prompt": "build site"}), content_type="application/json")
            self.assertEqual(r_timeout.status_code, 504)
            self.assertTrue(r_timeout.json().get("retryable"))

    # ------------------------------------------------------------------
    # 8. Rate limiting (direct IP + trusted proxy X-Forwarded-For)
    # ------------------------------------------------------------------
    def test_8_rate_limiting_per_ip_and_proxy(self):
        c = Client()
        body = json.dumps({"prompt": ""})
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="k", GENERATE_RATE_LIMIT_MAX=2, GENERATE_RATE_LIMIT_WINDOW=60, TRUST_PROXY_HEADERS=False):
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.1").status_code, 400)
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.1").status_code, 400)
            r3 = c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.1")
            self.assertEqual(r3.status_code, 429)
            self.assertIn("Retry-After", r3.headers)
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.2").status_code, 400)

        views._reset_rate_limit_state()
        with override_settings(ALLOWED_HOSTS=TEST_HOSTS, GEMINI_API_KEY="k", GENERATE_RATE_LIMIT_MAX=1, GENERATE_RATE_LIMIT_WINDOW=60, TRUST_PROXY_HEADERS=True):
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.99", HTTP_X_FORWARDED_FOR="203.0.113.1, 10.0.0.99").status_code, 400)
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.99", HTTP_X_FORWARDED_FOR="203.0.113.1, 10.0.0.99").status_code, 429)
            self.assertEqual(c.post("/api/generate/", data=body, content_type="application/json", REMOTE_ADDR="10.0.0.99", HTTP_X_FORWARDED_FOR="203.0.113.2, 10.0.0.99").status_code, 400)

    # ------------------------------------------------------------------
    # 9. Preview iframe security (sandbox + postMessage validation)
    # ------------------------------------------------------------------
    def test_9_preview_iframe_security(self):
        # Iframe keeps strict sandbox (allow-same-origin required for Chromium mobile DPR>1 rendering bug;
        # allow-top-navigation and allow-popups remain blocked)
        iframe_m = re.search(r'<iframe[^>]*id="preview-iframe"[^>]*>', self.template_html)
        self.assertIsNotNone(iframe_m)
        tag = iframe_m.group(0)
        self.assertIn("allow-scripts", tag)
        self.assertIn("allow-same-origin", tag)
        self.assertIn('referrerpolicy="no-referrer"', tag)
        self.assertNotIn("allow-top-navigation", tag)
        self.assertNotIn("allow-popups", tag)

        # Iframe listener verifies e.source === window.parent & validates accent hex
        self.assertIn("if (e.source !== window.parent) return;", self.inspector_js)
        self.assertIn('/^#[0-9a-fA-F]{3,8}$/.test(msg.accent)', self.inspector_js)

        # Host listener calls isValidInspectorMessage(e, previewIframe)
        self.assertIn("if (!isValidInspectorMessage(e, previewIframe)) return;", self.studio_js)

        # Test actual validator logic in Node
        out = _run_node(
            f"""
            const window = {{ location: {{ origin: "http://127.0.0.1:8000" }} }};
            {self.inspector_js.split('/* ========= Samsung-AI-Style', 1)[0]}
            const realWin = {{}};
            const fakeWin = {{}};
            const iframe = {{ contentWindow: realWin }};

            // Valid ready
            if (!isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "ready" }} }}, iframe)) throw new Error("Rejected valid ready");
            // Forged event.source MUST be rejected
            if (isValidInspectorMessage({{ source: fakeWin, origin: "null", data: {{ source: "webloom-inspector", type: "ready" }} }}, iframe)) throw new Error("Accepted wrong source");
            // Untrusted origin MUST be rejected
            if (isValidInspectorMessage({{ source: realWin, origin: "https://evil.example", data: {{ source: "webloom-inspector", type: "ready" }} }}, iframe)) throw new Error("Accepted evil origin");
            // Unknown message type MUST be rejected
            if (isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "eval-js" }} }}, iframe)) throw new Error("Accepted unknown type");
            // Unsafe navigate href MUST be rejected
            if (isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "navigate", href: "javascript:alert(1)" }} }}, iframe)) throw new Error("Accepted javascript: href");
            if (isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "navigate", href: "../secret.html" }} }}, iframe)) throw new Error("Accepted path traversal");
            if (!isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "navigate", href: "about.html" }} }}, iframe)) throw new Error("Rejected valid relative page");
            // Invalid replace-image-click index rejected
            if (isValidInspectorMessage({{ source: realWin, origin: "null", data: {{ source: "webloom-inspector", type: "replace-image-click", payload: {{ img_index: -1 }} }} }}, iframe)) throw new Error("Accepted negative img_index");
            // Invalid hex rejected
            if (isValidHexColor("red; background:url(javascript:1)")) throw new Error("Accepted unsafe CSS color");
            if (!isValidHexColor("#4f46e5")) throw new Error("Rejected valid hex");
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")

    # ------------------------------------------------------------------
    # 10. Export functionality (HTML, ZIP CRC32, binary assets & standalone offline CSS)
    # ------------------------------------------------------------------
    def test_10_export_zip_and_standalone_offline_css(self):
        self.assertIn('id="btn-export-standalone-zip"', self.template_html)
        self.assertIn('id="btn-export-standalone-css"', self.template_html)

        dirty_html = (
            VALID_HTML_INDEX
            + '<style id="webloom-inspector-style" data-webloom-ui="true">.wb-box{}</style>'
            + '<script id="webloom-inspector-script" data-webloom-ui="true">/*ui*/</script>'
        )
        raw_out = _run_node(
            f"""
            const sortedFileKeys = (o) => Object.keys(o || {{}}).sort((a,b) => a==="index.html" ? -1 : b==="index.html" ? 1 : a.localeCompare(b));
            {self.export_js}
            const input = {{
              "index.html": {json.dumps(dirty_html)},
              "about.html": {json.dumps(VALID_HTML_ABOUT)},
            }};
            const standalone = buildStandaloneExportFiles(input, "styles.css");
            const idx = standalone.files["index.html"];
            if (idx.includes("cdn.tailwindcss.com")) throw new Error("Tailwind CDN not stripped in offline export");
            if (idx.includes("webloom-inspector-script")) throw new Error("Inspector script leaked into export");
            if (!idx.includes('<link rel="stylesheet" href="styles.css" />')) throw new Error("Missing styles.css link");
            if (!idx.includes("href=\\"about.html\\"")) throw new Error("Internal nav link lost");
            if (!idx.includes("src=\\"assets/logo.png\\"")) throw new Error("Asset relative path lost");
            if (!idx.includes("console.log('ready')")) throw new Error("Page script lost");
            if (!standalone.css.includes(".brand-ring")) throw new Error("Custom inline <style> lost");
            if (!standalone.css.includes(".flex")) throw new Error("Used flex utility missing from CSS");
            if (!standalone.css.includes("@media (min-width: 768px)")) throw new Error("Responsive md: rule missing");

            const bundle = {{ ...standalone.files, "styles.css": standalone.css }};
            const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
            const blob = buildZipBlob(bundle, [{{ path: "assets/logo.png", bytes: pngBytes }}]);
            blob.arrayBuffer().then(buf => {{
              const arr = Array.from(new Uint8Array(buf));
              console.log(JSON.stringify(arr));
            }});
            """
        )
        zip_bytes = bytes(json.loads(raw_out))
        with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
            self.assertIsNone(zf.testzip())  # Validates CRC32 for every entry
            names = set(zf.namelist())
            self.assertEqual(names, {"index.html", "about.html", "styles.css", "assets/logo.png"})
            self.assertNotIn("webloom-inspector", zf.read("index.html").decode("utf-8"))
            self.assertTrue(zf.read("assets/logo.png").startswith(b"\x89PNG\r\n\x1a\n"))

    # ------------------------------------------------------------------
    # 11. Settings security defaults & safe .env.example
    # ------------------------------------------------------------------
    def test_11_settings_defaults_and_safe_env_example(self):
        def _load(env_overrides: dict):
            env = {k: v for k, v in os.environ.items() if k not in ("DJANGO_DEBUG", "DJANGO_SECRET_KEY")}
            env.update(env_overrides)
            # Disable load_dotenv so the developer's local .env cannot mask settings.py defaults
            code = (
                "import sys, dotenv; dotenv.load_dotenv = lambda *a, **kw: False; "
                f"sys.path.insert(0, r'{BASE_DIR}'); "
                "import template_builder.settings as s; print(s.DEBUG, bool(s.SECRET_KEY))"
            )
            return subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, timeout=15)

        self.assertIn("ImproperlyConfigured", _load({}).stderr)
        self.assertIn("ImproperlyConfigured", _load({"DJANGO_DEBUG": "False", "DJANGO_SECRET_KEY": "django-insecure-local-dev-change-me-webloom-template-builder"}).stderr)
        prod = _load({"DJANGO_DEBUG": "False", "DJANGO_SECRET_KEY": "strong-secret-key-xyz-987654321"})
        self.assertEqual(prod.returncode, 0, msg=prod.stderr)
        self.assertIn("False True", prod.stdout)
        dev = _load({"DJANGO_DEBUG": "True"})
        self.assertEqual(dev.returncode, 0, msg=dev.stderr)
        self.assertIn("True True", dev.stdout)

        # .env.example must contain NO live Gemini API key pattern
        env_example = ENV_EXAMPLE_PATH.read_text(encoding="utf-8")
        self.assertNotRegex(env_example, r"AIza[0-9A-Za-z_-]{20,}")
        self.assertIn("your-gemini-api-key-here", env_example)
        self.assertIn("DJANGO_SECRET_KEY=", env_example)

    # ------------------------------------------------------------------
    # 12. Mobile preview layout, Fluid reset, ResizeObserver & viewport meta
    # ------------------------------------------------------------------
    def test_12_mobile_preview_fluid_reset_and_viewport_meta(self):
        studio_css = STATIC_CSS_PATH.read_text(encoding="utf-8")

        # Distinct fluid vs simulated device CSS modes
        self.assertIn('#preview-pane[data-preview-mode="fluid"]', studio_css)
        self.assertIn('#preview-pane[data-preview-mode="device"]', studio_css)
        self.assertIn("min-width: 0;", studio_css)
        self.assertIn("min-height: 0;", studio_css)
        self.assertIn("env(safe-area-inset-bottom)", studio_css)

        # No stale hardcoded height: 640px inline style on #iframe-shell
        self.assertNotIn("height: 640px", self.template_html)
        self.assertIn('data-preview-mode="fluid"', self.template_html)

        # ResizeObserver & orientationchange wired; no undefined viewportMeta identifier
        self.assertIn("new ResizeObserver(", self.studio_js)
        self.assertIn("orientationchange", self.studio_js)
        self.assertNotIn("(viewportMeta &&", self.studio_js)

        # Test ensureViewportMeta (adds when missing, never duplicates) & resetPreviewInlineStyles in Node
        vp_fn = self.config_js.split("function ensureViewportMeta(", 1)[1].split("function getActiveProject(", 1)[0]
        vp_fn = "function ensureViewportMeta(" + vp_fn
        reset_fn = _extract_js_function(self.studio_js, "resetPreviewInlineStyles")
        out = _run_node(
            f"""
            {vp_fn}
            const missing = '<!DOCTYPE html><html><head><title>Test</title></head><body>Hi</body></html>';
            const withVp = ensureViewportMeta(missing);
            if ((withVp.match(/name="viewport"/gi) || []).length !== 1) throw new Error("Did not insert viewport meta");
            const again = ensureViewportMeta(withVp);
            if ((again.match(/name="viewport"/gi) || []).length !== 1) throw new Error("Duplicated viewport meta");

            const existing = '<html><head><meta content="width=device-width" name="viewport"></head><body>Ok</body></html>';
            if ((ensureViewportMeta(existing).match(/name\\s*=\\s*["']viewport["']/gi) || []).length !== 1) {{
              throw new Error("Duplicated existing reordered viewport meta");
            }}

            function mkStale() {{
              return {{ style: {{ width: "1440px", height: "900px", minWidth: "1440px", minHeight: "900px", maxWidth: "none", maxHeight: "none", transform: "scale(0.25)", transformOrigin: "top center", borderWidth: "6px", borderRadius: "30px" }} }};
            }}
            const iframeStage = mkStale(), iframeShell = mkStale(), iframeRevealLayer = mkStale(), previewIframe = mkStale();
            {reset_fn}
            resetPreviewInlineStyles();
            for (const el of [iframeStage, iframeShell, iframeRevealLayer, previewIframe]) {{
              for (const k of ["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight", "transform", "transformOrigin", "borderWidth", "borderRadius"]) {{
                if (el.style[k] !== "") throw new Error("Failed to clear stale style " + k);
              }}
            }}
            console.log("OK");
            """
        )
        self.assertEqual(out, "OK")


if __name__ == "__main__":
    unittest.main()
