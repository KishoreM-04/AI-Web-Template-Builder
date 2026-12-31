"""Automated tests for Webloom security, validation, reliability, and UX fixes."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from django.test import Client, SimpleTestCase, override_settings

from template_builder import views

BASE_DIR = Path(__file__).resolve().parent.parent
INDEX_HTML_PATH = BASE_DIR / "templates" / "index.html"

VALID_HTML_INDEX = (
    "<!DOCTYPE html><html><head><title>Kova Roasters — Coffee</title></head>"
    "<body><header><h1>Kova Roasters</h1></header><main><p>Welcome</p></main></body></html>"
)
VALID_HTML_ABOUT = (
    "<!DOCTYPE html><html><head><title>About — Kova Roasters</title></head>"
    "<body><main><h1>About Us</h1><p>Our story</p></main></body></html>"
)
INCOMPLETE_HTML = (
    "<!DOCTYPE html><html><head><title>Broken</title></head>"
    "<body><main><h1>Cut off mid-page"
)


def _extract_main_script(html_text: str) -> str:
    """Extract the main inline <script> block containing studio logic."""
    scripts = re.findall(r"<script(?:\s[^>]*)?>([\s\S]*?)</script>", html_text, flags=re.IGNORECASE)
    for s in scripts:
        if "function applyDirectTextEdit" in s:
            return s
    raise AssertionError("Could not find main Webloom studio <script> block in templates/index.html")


def _extract_inspector_script(main_script: str) -> str:
    """Extract the generated iframe inspector JavaScript snippet from templates/index.html."""
    marker = '<script id="webloom-inspector-script" data-webloom-ui="true">'
    idx = main_script.find(marker)
    if idx < 0:
        raise AssertionError("Could not find webloom-inspector-script marker in main script")
    start = idx + len(marker)
    end = main_script.find("<\\/script>", start)
    if end < 0:
        end = main_script.find("</script>", start)
    if end < 0:
        raise AssertionError("Could not find closing script tag for inspector snippet")
    raw = main_script[start:end].replace("\\\\", "\\").replace("\\`", "`")
    raw = re.sub(r"\$\{[^}]+\}", "''", raw)
    return raw


def _run_node(code: str) -> str:
    """Execute JavaScript code with Node.js and return stdout."""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
        tmp.write(code)
        tmp_path = tmp.name
    try:
        proc = subprocess.run(
            ["node", tmp_path],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        if proc.returncode != 0:
            raise AssertionError(f"Node script failed (rc={proc.returncode}):\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}")
        return proc.stdout.strip()
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


def _extract_js_function(source: str, func_name: str) -> str:
    """Extract a top-level JS function definition by balanced braces."""
    idx = source.find(f"function {func_name}(")
    if idx < 0:
        raise AssertionError(f"Function {func_name} not found")
    brace_start = source.find("{", idx)
    if brace_start < 0:
        raise AssertionError(f"Opening brace not found for {func_name}")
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


class WebloomFixesTests(SimpleTestCase):
    """Tests covering all 7 requested fixes plus key image-attach regressions."""

    def setUp(self):
        super().setUp()
        views._reset_rate_limit_state()
        self.html = INDEX_HTML_PATH.read_text(encoding="utf-8")
        self.main_js = _extract_main_script(self.html)

    # ------------------------------------------------------------------
    # Fix #1: Ask for confirmation before Reset
    # ------------------------------------------------------------------
    def test_1_reset_requires_confirmation(self):
        # Modal and controls exist
        self.assertIn('id="reset-confirm-modal"', self.html)
        self.assertIn('id="btn-cancel-reset"', self.html)
        self.assertIn('id="btn-confirm-reset"', self.html)
        self.assertIn('role="dialog"', self.html)
        self.assertIn('aria-modal="true"', self.html)

        # Clicking Reset opens confirmation modal instead of wiping immediately
        self.assertIn('btnClearHistory.addEventListener("click", openResetConfirmModal);', self.html)
        self.assertIn('btnConfirmReset.addEventListener("click", performProjectReset);', self.html)
        self.assertIn('btnCancelReset.addEventListener("click", closeResetConfirmModal);', self.html)

        # Behavior check: Escape closes reset modal without calling performProjectReset
        open_fn = _extract_js_function(self.main_js, "openResetConfirmModal")
        close_fn = _extract_js_function(self.main_js, "closeResetConfirmModal")
        perform_fn = _extract_js_function(self.main_js, "performProjectReset")
        self.assertNotIn("p.files = {}", open_fn)
        self.assertIn("p.files = {}", perform_fn)
        self.assertIn("closeResetConfirmModal()", perform_fn)
        self.assertIn("closeImagesModal(); closeQuickReplaceModal(); closeResetConfirmModal();", self.main_js)

        node_out = _run_node(
            f"""
            function makeClassList(initial = []) {{
              const set = new Set(initial);
              return {{
                add: (...xs) => xs.forEach(x => set.add(x)),
                remove: (...xs) => xs.forEach(x => set.delete(x)),
                contains: (x) => set.has(x),
              }};
            }}
            const project = {{ name: "Kova", files: {{ "index.html": "<html/>" }}, history: [{{ id: "v1" }}], activeFile: "index.html", openTabs: ["index.html"], activeHistoryId: "v1" }};
            const resetConfirmModal = {{ classList: makeClassList(["hidden"]) }};
            const resetConfirmProjectName = {{ textContent: "" }};
            const resetConfirmDetail = {{ textContent: "" }};
            const btnCancelReset = {{ focused: false, focus() {{ this.focused = true; }} }};
            const getActiveProject = () => project;
            const sortedFileKeys = (f) => Object.keys(f || {{}});
            let saved = 0, cleared = 0, rendered = 0;
            const saveProjects = () => {{ saved++; }};
            const clearSelection = () => {{ cleared++; }};
            const renderActiveProject = () => {{ rendered++; }};
            const showToast = () => {{}};

            {open_fn}
            {close_fn}
            {perform_fn}

            // Step 1: Opening modal does NOT wipe project
            openResetConfirmModal();
            if (resetConfirmModal.classList.contains("hidden")) throw new Error("Modal did not open");
            if (!btnCancelReset.focused) throw new Error("Cancel button should receive focus");
            if (Object.keys(project.files).length !== 1 || project.history.length !== 1) throw new Error("Project wiped before confirmation");

            // Step 2: Cancelling keeps project intact
            closeResetConfirmModal();
            if (!resetConfirmModal.classList.contains("hidden")) throw new Error("Modal did not close");
            if (Object.keys(project.files).length !== 1 || saved !== 0) throw new Error("Project modified on cancel");

            // Step 3: Confirming resets project
            openResetConfirmModal();
            performProjectReset();
            if (Object.keys(project.files).length !== 0 || project.history.length !== 0 || saved !== 1 || rendered !== 1) {{
              throw new Error("Project did not reset after confirmation");
            }}
            console.log("OK");
            """
        )
        self.assertEqual(node_out, "OK")

    # ------------------------------------------------------------------
    # Fix #2: Inline text edit edits ONLY edited text nodes, keeps icons/tags, matches textContent
    # ------------------------------------------------------------------
    def test_2_inline_text_edit_preserves_child_tags_and_uses_textcontent(self):
        # Extract inline text editing block from iframe inspector
        start_marker = "/* ---- Direct inline text editing"
        end_marker = "function refreshLocked()"
        self.assertIn(start_marker, self.main_js)
        iframe_text_block = self.main_js.split(start_marker, 1)[1].split(end_marker, 1)[0]
        # Must NOT reference innerText anywhere in inline text editing logic
        self.assertNotIn("innerText", iframe_text_block)

        # Parent applyDirectTextEdit must NOT reference innerText and must update text nodes
        norm_fn = _extract_js_function(self.main_js, "normalizeTextContent")
        collect_fn = _extract_js_function(self.main_js, "collectEditableTextNodesInDoc")
        space_fn = _extract_js_function(self.main_js, "applyPreserveBoundarySpace")
        apply_fn = _extract_js_function(self.main_js, "applyDirectTextEdit")
        self.assertNotIn("innerText", apply_fn)
        self.assertIn("node.nodeValue = nextVal", apply_fn)

        # Run the actual applyDirectTextEdit function in Node with a realistic mock DOM
        # containing: <button><svg><path/></svg> Start free <span>→</span></button>
        node_out = _run_node(
            f"""
            const NodeFilter = {{ SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 }};

            function mkText(val, parent) {{
              return {{ nodeType: 3, nodeValue: val, parentElement: parent, get textContent() {{ return this.nodeValue; }}, set textContent(v) {{ this.nodeValue = v; }} }};
            }}
            function mkEl(tag, attrs = {{}}, children = [], parent = null) {{
              const el = {{
                nodeType: 1,
                tagName: tag.toUpperCase(),
                attrs,
                childNodes: [],
                parentElement: parent,
                get children() {{ return this.childNodes.filter(c => c.nodeType === 1); }},
                get textContent() {{ return this.childNodes.map(c => c.textContent).join(""); }},
                set textContent(v) {{ this.childNodes = [mkText(String(v), this)]; }},
                closest(sel) {{
                  let cur = this;
                  while (cur) {{
                    if (cur.tagName && cur.tagName.toLowerCase() === sel.toLowerCase()) return cur;
                    cur = cur.parentElement;
                  }}
                  return null;
                }},
                outerHTML() {{
                  const attrStr = Object.entries(this.attrs).map(([k, v]) => ` ${{k}}="${{v}}"`).join("");
                  return `<${{this.tagName.toLowerCase()}}${{attrStr}}>` + this.childNodes.map(c => c.nodeType === 3 ? c.nodeValue : c.outerHTML()).join("") + `</${{this.tagName.toLowerCase()}}>`;
                }}
              }};
              children.forEach(c => {{ c.parentElement = el; el.childNodes.push(c); }});
              return el;
            }}

            // Build button with <svg> icon + text node + <span> badge
            const svgPath = mkEl("path", {{ d: "M1 1" }}, []);
            const svgIcon = mkEl("svg", {{ class: "icon" }}, [svgPath]);
            const textBefore = mkText(" Start free ", null);
            const badge = mkEl("span", {{ class: "badge" }}, [mkText("New", null)]);
            const button = mkEl("button", {{ id: "cta" }}, [svgIcon, textBefore, badge]);

            // Walk tree to verify innerText is ignored and textContent is matched!
            Object.defineProperty(button, "innerText", {{ get() {{ return "WRONG INNER TEXT"; }} }});

            const mockDoc = {{
              querySelectorAll: (sel) => sel === "button" ? [button] : [],
              createTreeWalker: (root, what, filter) => {{
                const flat = [];
                function visit(node) {{
                  for (const ch of node.childNodes || []) {{
                    if (ch.nodeType === 3) {{
                      if (filter.acceptNode(ch) === NodeFilter.FILTER_ACCEPT) flat.push(ch);
                    }} else if (ch.nodeType === 1) {{
                      visit(ch);
                    }}
                  }}
                }}
                visit(root);
                let idx = -1;
                return {{ nextNode: () => (++idx < flat.length ? flat[idx] : null) }};
              }},
            }};

            class DOMParser {{
              parseFromString() {{ return mockDoc; }}
            }}

            const project = {{
              files: {{ "index.html": "<button/>" }},
              activeFile: "index.html",
              history: [],
              activeHistoryId: null,
            }};
            const getActiveProject = () => project;
            const stripAnyWeBloomArtifacts = () => {{}};
            const serializeDocWithDoctype = () => button.outerHTML();
            const uid = (p) => p + "_1";
            const saveProjects = () => {{}};
            const renderCodeLines = () => {{}};
            const codeStats = {{ textContent: "" }};
            const renderHistory = () => {{}};
            const renderProjectsRail = () => {{}};
            const toasts = [];
            const showToast = (t, m, _a, _b, kind) => toasts.push({{ t, m, kind }});

            {norm_fn}
            {collect_fn}
            {space_fn}
            {apply_fn}

            // Edit ONLY node_index 0 (" Start free " -> "Book now")
            applyDirectTextEdit({{
              tag: "button",
              tag_index: 0,
              original_text: "Start free New",
              new_text: "Book now New",
              node_edits: [{{ node_index: 0, original_node_text: " Start free ", new_node_text: "Book now" }}],
            }});

            const out = project.files["index.html"];
            if (!out.includes('<svg class="icon"><path d="M1 1"></path></svg>')) throw new Error("SVG icon lost: " + out);
            if (!out.includes('<span class="badge">New</span>')) throw new Error("Child span lost: " + out);
            if (!out.includes(" Book now ")) throw new Error("Text node not updated with boundary space: " + out);
            if (out.includes("Start free")) throw new Error("Old text remained: " + out);

            // Also verify legacy payload WITHOUT node_edits refuses to clobber child tags
            const before = project.files["index.html"];
            applyDirectTextEdit({{
              tag: "button",
              tag_index: 0,
              original_text: "Book now New",
              new_text: "Destroyed",
            }});
            if (project.files["index.html"] !== before) throw new Error("Legacy edit clobbered child elements!");
            if (!toasts.some(t => t.kind === "danger")) throw new Error("Expected warning toast when refusing unsafe child wipe");

            console.log("OK");
            """
        )
        self.assertEqual(node_out, "OK")

    # ------------------------------------------------------------------
    # Fix #3: Regenerate & Retry keep attached images; Regenerate applies later edit requests
    # ------------------------------------------------------------------
    def test_3_regenerate_and_retry_keep_images_and_apply_later_edits(self):
        # Verify executeTask stores attachedImages on retryCtx AND history entry
        self.assertIn("attachedImages: cloneAttachmentMeta(task.attachedImages),", self.main_js)
        self.assertIn("attachedImages: cloneAttachmentMeta(errorRetryTask.attachedImages),", self.main_js)
        self.assertIn("const regenReq = buildRegenerateRequest(p);", self.main_js)

        clone_fn = _extract_js_function(self.main_js, "cloneAttachmentMeta")
        regen_fn = _extract_js_function(self.main_js, "buildRegenerateRequest")

        node_out = _run_node(
            f"""
            const composerInput = {{ value: "" }};
            const promptAttachments = [{{ path: "assets/extra.webp", role: "photo", name: "extra.webp", width: 800, height: 600, dataUrl: "data:image/webp;base64,SECRET" }}];
            const projectImages = {{
              p1: [{{ path: "assets/hero.jpg", role: "photo", name: "hero.jpg", width: 1200, height: 800 }}],
            }};
            const proj = {{
              id: "p1",
              activeHistoryId: "v5",
              history: [
                {{
                  id: "v1",
                  kind: "generate",
                  prompt: "Build a bakery website for Malabar Crust.",
                  attachedImages: [{{ path: "assets/logo.png", role: "logo", name: "logo.png", width: 256, height: 256, dataUrl: "data:image/png;base64,SHOULD_NOT_LEAK" }}],
                }},
                {{
                  id: "v2",
                  kind: "edit",
                  prompt: "Switch to a warm cream color scheme",
                  attachedImages: [],
                }},
                {{
                  id: "v3",
                  kind: "targeted",
                  targetLabel: "<header>",
                  prompt: "Make the navbar sticky",
                  attachedImages: [],
                }},
                {{
                  id: "v4",
                  kind: "text-edit",
                  originalText: "Welcome",
                  newText: "Fresh daily sourdough",
                  prompt: 'Changed text: "Fresh daily sourdough"',
                }},
                {{
                  id: "v5",
                  kind: "image",
                  targetLabel: "assets/hero.jpg",
                  prompt: "Replaced image with hero.jpg",
                }},
              ],
            }};

            {clone_fn}
            {regen_fn}

            const res = buildRegenerateRequest(proj);
            if (!res.prompt.includes("Build a bakery website for Malabar Crust.")) throw new Error("Missing base prompt");
            if (!res.prompt.includes("Switch to a warm cream color scheme")) throw new Error("Missing edit prompt");
            if (!res.prompt.includes("Make the navbar sticky")) throw new Error("Missing targeted edit prompt");
            if (!res.prompt.includes('Change text "Welcome" to "Fresh daily sourdough"')) throw new Error("Missing text-edit change");
            if (!res.prompt.includes("Use uploaded image assets/hero.jpg")) throw new Error("Missing image replacement note");

            const paths = res.attachedImages.map(a => a.path);
            if (!paths.includes("assets/logo.png")) throw new Error("Lost original logo attachment");
            if (!paths.includes("assets/hero.jpg")) throw new Error("Lost replaced image attachment");
            if (!paths.includes("assets/extra.webp")) throw new Error("Lost pending prompt attachment");
            if (JSON.stringify(res.attachedImages).includes("data:image")) throw new Error("Base64 dataUrl leaked into metadata!");
            console.log("OK");
            """
        )
        self.assertEqual(node_out, "OK")

    # ------------------------------------------------------------------
    # Fix #4: If ANY returned file is incomplete, reject the WHOLE response
    # ------------------------------------------------------------------
    def test_4_reject_whole_response_if_any_file_incomplete(self):
        # Case A: First file valid, second file truncated (no </html> or ===END_FILE===)
        raw_truncated_second = (
            f"===PROJECT_NAME: Kova Roasters===\n"
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{INCOMPLETE_HTML}\n"
        )
        self.assertEqual(views.parse_multi_file_response(raw_truncated_second), {})

        # Case B: First file valid, second file missing ===END_FILE=== even though HTML closes
        raw_missing_end = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{VALID_HTML_ABOUT}\n"
        )
        self.assertEqual(views.parse_multi_file_response(raw_missing_end), {})

        # Case C: First file valid, second file has ===END_FILE=== but incomplete HTML
        raw_bad_html_with_end = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{INCOMPLETE_HTML}\n===END_FILE===\n"
        )
        self.assertEqual(views.parse_multi_file_response(raw_bad_html_with_end), {})

        # Case D: Both files valid and closed -> succeeds
        raw_valid = (
            f"===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE===\n"
            f"===FILE: about.html===\n{VALID_HTML_ABOUT}\n===END_FILE===\n"
        )
        parsed = views.parse_multi_file_response(raw_valid)
        self.assertEqual(set(parsed.keys()), {"index.html", "about.html"})

        # Case E: End-to-end /api/generate/ returns HTTP 502 and does NOT return partial files
        mock_response = MagicMock()
        mock_response.candidates = []
        mock_response.text = raw_truncated_second
        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = mock_response

        with override_settings(
            ALLOWED_HOSTS=["127.0.0.1", "localhost", "testserver"],
            GEMINI_API_KEY="test-key",
            GENERATE_RATE_LIMIT_MAX=50,
        ):
            with patch.object(views.genai, "Client", return_value=mock_client):
                resp = Client().post(
                    "/api/generate/",
                    data=json.dumps({"prompt": "Create 2 pages", "mode": "generate"}),
                    content_type="application/json",
                )
        self.assertEqual(resp.status_code, 502)
        body = resp.json()
        self.assertNotIn("files", body)
        self.assertTrue(body.get("retryable"))

    # ------------------------------------------------------------------
    # Fix #5: Rate-limit /api/generate/ per IP
    # ------------------------------------------------------------------
    def test_5_rate_limit_generate_per_ip(self):
        client = Client()
        with override_settings(
            ALLOWED_HOSTS=["127.0.0.1", "localhost", "testserver"],
            GEMINI_API_KEY="test-key",
            GENERATE_RATE_LIMIT_MAX=2,
            GENERATE_RATE_LIMIT_WINDOW=60,
            TRUST_PROXY_HEADERS=False,
        ):
            payload = json.dumps({"prompt": "", "mode": "generate"})  # Fast 400 after passing limiter
            r1 = client.post("/api/generate/", data=payload, content_type="application/json", REMOTE_ADDR="10.0.0.1")
            r2 = client.post("/api/generate/", data=payload, content_type="application/json", REMOTE_ADDR="10.0.0.1")
            r3 = client.post("/api/generate/", data=payload, content_type="application/json", REMOTE_ADDR="10.0.0.1")
            # Different IP must NOT be blocked
            r_other = client.post("/api/generate/", data=payload, content_type="application/json", REMOTE_ADDR="10.0.0.2")

        self.assertEqual(r1.status_code, 400)
        self.assertEqual(r2.status_code, 400)
        self.assertEqual(r3.status_code, 429)
        self.assertIn("Retry-After", r3.headers)
        self.assertGreaterEqual(int(r3.headers["Retry-After"]), 1)
        self.assertTrue(r3.json().get("retryable"))
        self.assertEqual(r_other.status_code, 400)

    # ------------------------------------------------------------------
    # Fix #6: Never invent ratings, reviews, prices or hours; use placeholders
    # ------------------------------------------------------------------
    def test_6_system_instructions_forbid_inventing_business_facts(self):
        for name, instruction in (
            ("GENERATE_SYSTEM_INSTRUCTION", views.GENERATE_SYSTEM_INSTRUCTION),
            ("EDIT_SYSTEM_INSTRUCTION", views.EDIT_SYSTEM_INSTRUCTION),
            ("TARGETED_EDIT_SYSTEM_INSTRUCTION", views.TARGETED_EDIT_SYSTEM_INSTRUCTION),
        ):
            low = instruction.lower()
            for term in ("never invent", "ratings", "reviews", "prices", "hours", "placeholder"):
                self.assertIn(term, low, msg=f"{name} is missing '{term}'")

    # ------------------------------------------------------------------
    # Fix #7: Default DEBUG to False and require DJANGO_SECRET_KEY in production
    # ------------------------------------------------------------------
    def test_7_debug_defaults_false_and_requires_secret_key(self):
        def _load_settings_in_subprocess(env_overrides: dict) -> subprocess.CompletedProcess:
            env = {k: v for k, v in os.environ.items() if k not in ("DJANGO_DEBUG", "DJANGO_SECRET_KEY")}
            env.update(env_overrides)
            code = (
                "import sys; sys.path.insert(0, r'" + str(BASE_DIR) + "'); "
                "import template_builder.settings as s; "
                "print(f'DEBUG={s.DEBUG};HAS_KEY={bool(s.SECRET_KEY)}')"
            )
            return subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, timeout=15)

        # A: Unset env -> DEBUG defaults to False -> MUST fail with ImproperlyConfigured
        proc_default = _load_settings_in_subprocess({})
        self.assertNotEqual(proc_default.returncode, 0)
        self.assertIn("ImproperlyConfigured", proc_default.stderr)

        # B: DJANGO_DEBUG=False with insecure placeholder key -> MUST fail
        proc_insecure = _load_settings_in_subprocess({
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "django-insecure-local-dev-change-me-webloom-template-builder",
        })
        self.assertNotEqual(proc_insecure.returncode, 0)
        self.assertIn("ImproperlyConfigured", proc_insecure.stderr)

        # C: DJANGO_DEBUG=False with strong DJANGO_SECRET_KEY -> MUST succeed with DEBUG=False
        proc_prod = _load_settings_in_subprocess({
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a-strong-production-secret-key-for-testing-123456",
        })
        self.assertEqual(proc_prod.returncode, 0, msg=proc_prod.stderr)
        self.assertIn("DEBUG=False;HAS_KEY=True", proc_prod.stdout)

        # D: DJANGO_DEBUG=True without DJANGO_SECRET_KEY -> dev fallback allowed
        proc_dev = _load_settings_in_subprocess({"DJANGO_DEBUG": "True"})
        self.assertEqual(proc_dev.returncode, 0, msg=proc_dev.stderr)
        self.assertIn("DEBUG=True;HAS_KEY=True", proc_dev.stdout)

    # ------------------------------------------------------------------
    # Additional regression checks (syntax + prompt image attach / quick replace)
    # ------------------------------------------------------------------
    def test_frontend_js_syntax_and_image_features(self):
        # Main script parses cleanly in Node
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write(self.main_js)
            main_path = tmp.name
        try:
            proc = subprocess.run(["node", "--check", main_path], capture_output=True, text=True, timeout=15)
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        finally:
            os.unlink(main_path)

        # Iframe inspector script parses cleanly in Node
        inspector_js = _extract_inspector_script(self.main_js)
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write(inspector_js)
            insp_path = tmp.name
        try:
            proc = subprocess.run(["node", "--check", insp_path], capture_output=True, text=True, timeout=15)
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        finally:
            os.unlink(insp_path)

        # Prompt-image attach & quick-replace modal hooks exist
        for marker in (
            'id="composer-attachments"',
            'id="btn-attach-prompt-image"',
            'id="input-prompt-image"',
            'id="quick-replace-modal"',
            'id="btn-float-replace-img"',
            'replace-image-click',
        ):
            self.assertIn(marker, self.html)

        # Backend forwards ONLY attached_images metadata (never raw base64) to Gemini
        captured = {}

        def _fake_generate(model, contents, config):
            captured["contents"] = contents
            resp = MagicMock()
            resp.candidates = []
            resp.text = f"===PROJECT_NAME: Kova===\n===FILE: index.html===\n{VALID_HTML_INDEX}\n===END_FILE==="
            return resp

        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = _fake_generate

        with override_settings(
            ALLOWED_HOSTS=["127.0.0.1", "localhost", "testserver"],
            GEMINI_API_KEY="test-key",
            GENERATE_RATE_LIMIT_MAX=50,
        ):
            with patch.object(views.genai, "Client", return_value=mock_client):
                resp = Client().post(
                    "/api/generate/",
                    data=json.dumps({
                        "prompt": "Build a cafe site with our logo",
                        "mode": "generate",
                        "attached_images": [
                            {
                                "path": "assets/kova-logo.png",
                                "role": "logo",
                                "name": "kova-logo.png",
                                "width": 256,
                                "height": 256,
                                "dataUrl": "data:image/png;base64,SUPER_SECRET_BYTES",
                            }
                        ],
                    }),
                    content_type="application/json",
                )
        self.assertEqual(resp.status_code, 200)
        self.assertIn('src="assets/kova-logo.png"', captured["contents"])
        self.assertIn("role=logo", captured["contents"])
        self.assertNotIn("SUPER_SECRET_BYTES", captured["contents"])
        self.assertNotIn("data:image/", captured["contents"])


if __name__ == "__main__":
    unittest.main()
