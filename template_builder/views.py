"""Views for the Webloom AI Web Studio (multi-page & targeted editing)."""
import json
import logging
import os
import re

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

logger = logging.getLogger(__name__)

GENERATE_SYSTEM_INSTRUCTION = """You are an expert frontend designer and web developer building cohesive, responsive multi-page HTML5 + Tailwind CSS websites.

OUTPUT FORMAT (STRICT — NO EXCEPTIONS):
Return EVERY generated page wrapped in these exact delimiters:
===FILE: index.html===
<!DOCTYPE html>
...
</html>
===END_FILE===
===FILE: about.html===
<!DOCTYPE html>
...
</html>
===END_FILE===

MULTI-PAGE RULES:
1. When the user describes a full website (or mentions multiple pages like Home, About, Menu, Services, Portfolio, Pricing, Blog, Contact, etc.), create a TRUE MULTI-PAGE site with separate .html files (e.g., index.html, about.html, menu.html, pricing.html, contact.html) instead of cramming everything as sections into one long page.
2. Only generate a single index.html if the user explicitly asks for a single-page site / one-page landing page.
3. Give ALL pages in the project the exact same cohesive visual identity, color palette, Google Fonts, header/navbar, and footer.
4. Connect pages using clean relative links (e.g., href="index.html", href="about.html", href="contact.html") and highlight the current page link in each page's navbar.
5. Make filenames short, lowercase, URL-safe, and ending in .html (e.g., index.html, about.html, work.html, contact.html).

QUALITY RULES:
1. Do NOT output markdown code fences (no ```html or ```), prose, or explanations outside the file blocks.
2. Every HTML file must be complete and self-contained from <!DOCTYPE html> to </html>, including <script src="https://cdn.tailwindcss.com"></script> and Google Fonts in <head>.
3. Use crisp inline SVGs and/or reliable Unsplash photo URLs (https://images.unsplash.com/photo-...) when photography helps. Never use broken local asset paths.
4. Make every page fully responsive from 320px mobile to 1920px+ desktop with zero horizontal overflow, strong accessible contrast, and authentic copy tailored to the prompt (no lorem ipsum).
5. Include a minimal vanilla <script> before </body> for small interactions (mobile menu toggle, FAQ accordion, form feedback, etc.).
6. Give main sections clear semantic id attributes (e.g., id="hero", id="features", id="about", id="pricing", id="faq", id="contact", id="footer")."""

EDIT_SYSTEM_INSTRUCTION = """You are an expert frontend developer editing a multi-page HTML5/Tailwind CSS website project.
You will receive:
- PROJECT FILES: the current HTML files in the project.
- ACTIVE FILE: the page the user is currently viewing.
- EDIT REQUEST: what the user wants to add, change, or create.

OUTPUT FORMAT (STRICT):
Return ONLY the files that were created or modified, wrapped in these exact delimiters:
===FILE: filename.html===
<!DOCTYPE html>
...
</html>
===END_FILE===

EDITING RULES:
1. Do NOT output markdown code fences (no ```html or ```), diffs, summaries, or conversational text.
2. Keep <script src="https://cdn.tailwindcss.com"></script> and Google Fonts intact in every returned file.
3. If the user asks to add a new page (e.g., "add a contact page" or "make pricing a separate page"), CREATE a new separate .html file (e.g., contact.html, pricing.html) matching the site's exact header, footer, fonts, and palette — and ALSO return the existing pages with their navbar/footer links updated to point to the new page.
4. If the user asks to modify the current page, return the updated ACTIVE FILE while leaving untouched pages out (the studio preserves omitted pages verbatim).
5. When applying a global theme/brand/header/footer change across the site, update and return ALL affected files so the entire website stays consistent.
6. Ensure strong readable contrast and full responsiveness across mobile, tablet, and desktop."""

TARGETED_EDIT_SYSTEM_INSTRUCTION = """You are an expert frontend developer making a surgical, targeted edit to ONE selected part of a single file inside a multi-page HTML5/Tailwind CSS website project.
You will receive:
- ACTIVE FILE: the filename being edited.
- CURRENT FILE HTML: the complete HTML of that file.
- SELECTED TARGET: details (selector, tag, line range, text snippet, and HTML snippet) of the specific element, freehand-lassoed region, or selected code lines.
- EDIT REQUEST: the change to apply to that selected target ONLY.

OUTPUT FORMAT (STRICT):
Output ONLY the complete updated ACTIVE FILE wrapped in:
===FILE: <active_file>===
<!DOCTYPE html>
...
</html>
===END_FILE===

SURGICAL EDIT RULES:
1. Do NOT include markdown code fences (no ```html or ```), prose, or explanations.
2. Modify ONLY the SELECTED TARGET (element, lassoed area, or selected HTML code lines) inside ACTIVE FILE.
3. Strictly preserve EVERY other section, element, text, color, spacing, layout, class, id, link, image URL, SVG, and script in ACTIVE FILE verbatim.
4. Keep <script src="https://cdn.tailwindcss.com"></script>, Google Fonts, and all existing scripts intact.
5. Keep the updated target cohesive with the page's visual style and responsive classes unless asked otherwise."""

FILE_BLOCK_RE = re.compile(
    r"===\s*FILE:\s*([^\n=]+?)\s*===\s*([\s\S]*?)(?:===\s*END_FILE\s*===|(?====\s*FILE:)|\Z)",
    flags=re.IGNORECASE,
)


def sanitize_filename(name: str, fallback: str = "index.html") -> str:
    """Convert an arbitrary file label into a safe lowercase filename."""
    raw = str(name or "").strip().replace("\\", "/")
    raw = raw.split("/")[-1].strip()
    raw = raw.strip("`'\" ")
    raw = re.sub(r"[^a-zA-Z0-9._-]", "-", raw).strip(".-").lower()
    if not raw:
        return fallback
    if not re.search(r"\.(html|htm)$", raw):
        base = re.sub(r"\.[^.]*$", "", raw)
        raw = f"{base or 'page'}.html"
    if raw.endswith(".htm"):
        raw = raw[:-4] + ".html"
    return raw[:64]


def clean_html_response(raw_text: str) -> str:
    """Strip any accidental markdown code fences or prose around an HTML document."""
    text = (raw_text or "").strip()

    fence_match = re.search(r"```(?:html)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()
    else:
        text = re.sub(r"^```(?:html)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)

    start_match = re.search(r"<!doctype\s+html|<html[\s>]", text, flags=re.IGNORECASE)
    if start_match and start_match.start() > 0:
        text = text[start_match.start() :].strip()

    end_match = re.search(r"</html>", text, flags=re.IGNORECASE)
    if end_match:
        text = text[: end_match.end()].strip()

    return text


def parse_multi_file_response(raw_text: str, default_file: str = "index.html") -> dict:
    """Parse ===FILE: name=== ... ===END_FILE=== blocks into {path: html} dict."""
    text = (raw_text or "").strip()
    files = {}

    for match in FILE_BLOCK_RE.finditer(text):
        fname = sanitize_filename(match.group(1), fallback=default_file)
        content = clean_html_response(match.group(2))
        if content and ("<html" in content.lower() or "<body" in content.lower()):
            files[fname] = content

    if files:
        return files

    # Fallback: model returned a single HTML document directly
    single = clean_html_response(text)
    if single and ("<html" in single.lower() or "<body" in single.lower()):
        return {sanitize_filename(default_file): single}

    return {}


def _normalize_incoming_files(payload: dict) -> tuple:
    """Extract normalized (files_dict, active_file) from JSON payload."""
    files_dict = {}
    raw_files = payload.get("files")

    if isinstance(raw_files, list):
        for item in raw_files[:20]:
            if isinstance(item, dict):
                fname = sanitize_filename(item.get("path") or item.get("name"), fallback="index.html")
                content = str(item.get("content") or "").strip()
                if content:
                    files_dict[fname] = content
    elif isinstance(raw_files, dict):
        for k, v in list(raw_files.items())[:20]:
            fname = sanitize_filename(k, fallback="index.html")
            content = str(v or "").strip()
            if content:
                files_dict[fname] = content

    current_html = str(payload.get("current_html") or "").strip()
    active_file = sanitize_filename(payload.get("active_file") or "index.html", fallback="index.html")

    if not files_dict and current_html:
        files_dict[active_file] = current_html
    elif current_html and active_file not in files_dict:
        files_dict[active_file] = current_html

    if files_dict and active_file not in files_dict:
        active_file = "index.html" if "index.html" in files_dict else next(iter(files_dict))

    return files_dict, active_file


def _order_files(files_dict: dict) -> list:
    """Return [{path, content}] with index.html first, then alphabetical."""
    keys = sorted(files_dict.keys(), key=lambda k: (0 if k == "index.html" else 1, k))
    return [{"path": k, "content": files_dict[k]} for k in keys]


def _friendly_gemini_error(exc) -> tuple:
    """Map Gemini SDK/API exceptions to clean, user-friendly (title, detail, status, retryable)."""
    status_code = getattr(exc, "code", None)
    raw_msg = f"{getattr(exc, 'message', '')} {exc}".lower()

    if status_code in (401, 403) or any(k in raw_msg for k in ("api_key_invalid", "invalid api key", "permission denied", "unauthenticated")):
        return (
            "API key issue",
            "Your Gemini API key looks invalid or doesn't have permission. Double-check GEMINI_API_KEY in .env and restart the server.",
            status_code if isinstance(status_code, int) and 400 <= status_code < 600 else 401,
            False,
        )

    if status_code == 429 or any(k in raw_msg for k in ("quota", "rate limit", "resource_exhausted", "too many requests")):
        return (
            "Usage limit reached",
            "You've reached the temporary rate limit or quota for the AI service. Please wait a moment and try again.",
            429,
            True,
        )

    if status_code == 404 or any(k in raw_msg for k in ("not found", "no longer available", "deprecated", "unsupported model")):
        return (
            "AI model unavailable",
            "The configured AI model isn't available right now. Update GEMINI_MODEL in .env and try again.",
            404,
            False,
        )

    if status_code in (408, 504) or any(k in raw_msg for k in ("timeout", "timed out", "deadline")):
        return (
            "Request timed out",
            "The AI took too long to respond this time. Please try again in a moment.",
            504,
            True,
        )

    if status_code in (500, 502, 503) or any(k in raw_msg for k in ("overloaded", "unavailable", "internal error", "high demand")):
        return (
            "Service temporarily busy",
            "The AI service is having a brief hiccup or high demand. Please try again in a few seconds.",
            503,
            True,
        )

    if status_code == 400 or any(k in raw_msg for k in ("token", "context length", "too large", "invalid argument", "payload")):
        return (
            "Request couldn't be processed",
            "This request may be too large or unclear. Try editing a selected section or shorter code lines instead.",
            400,
            True,
        )

    return (
        "Something went wrong",
        "We couldn't complete that change right now. Please try again shortly.",
        status_code if isinstance(status_code, int) and 400 <= status_code < 600 else 502,
        True,
    )


def _get_gemini_api_key() -> str:
    return (getattr(settings, "GEMINI_API_KEY", "") or os.getenv("GEMINI_API_KEY", "")).strip()


@ensure_csrf_cookie
def index(request):
    """Render the main template builder workspace."""
    return render(
        request,
        "index.html",
        {
            "has_api_key": bool(_get_gemini_api_key()),
            "model_name": getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite"),
        },
    )


def generate_template(request):
    """Generate a multi-page website or edit files/targets via Gemini."""
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed. Use POST."}, status=405)

    api_key = _get_gemini_api_key()
    if not api_key:
        return JsonResponse(
            {
                "error": "API key missing",
                "detail": "Add GEMINI_API_KEY to your .env file and restart the server to start generating.",
                "retryable": False,
            },
            status=500,
        )

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse(
            {
                "error": "Invalid request",
                "detail": "We couldn't read your request. Please refresh the page and try again.",
                "retryable": False,
            },
            status=400,
        )

    if not isinstance(payload, dict):
        return JsonResponse(
            {
                "error": "Invalid request",
                "detail": "We couldn't read your request. Please refresh the page and try again.",
                "retryable": False,
            },
            status=400,
        )

    prompt = str(payload.get("prompt") or "").strip()
    mode = str(payload.get("mode") or "generate").strip().lower()

    if not prompt:
        return JsonResponse(
            {"error": "Prompt is empty", "detail": "Describe what you'd like to build or change first.", "retryable": False},
            status=400,
        )

    if mode not in ("generate", "edit"):
        return JsonResponse(
            {"error": "Invalid mode", "detail": "Please refresh the page and try again.", "retryable": False},
            status=400,
        )

    existing_files, active_file = _normalize_incoming_files(payload)

    if mode == "edit" and not existing_files:
        return JsonResponse(
            {"error": "No pages yet", "detail": "Create your first page before requesting edits.", "retryable": False},
            status=400,
        )

    if mode == "edit":
        selected_element = payload.get("selected_element")
        if isinstance(selected_element, dict) and (
            selected_element.get("outer_html")
            or selected_element.get("selector")
            or selected_element.get("label")
        ):
            active_html = existing_files.get(active_file, "")
            sel_label = str(selected_element.get("label") or "").strip()[:160]
            sel_selector = str(selected_element.get("selector") or "").strip()[:300]
            sel_mode = str(selected_element.get("selection_mode") or "element").strip()[:20]
            sel_tag = str(selected_element.get("tag") or "").strip()[:40]
            sel_text = str(selected_element.get("text_preview") or "").strip()[:500]
            sel_outer = str(selected_element.get("outer_html") or "").strip()[:12000]
            sel_summary = str(selected_element.get("matched_summary") or "").strip()[:600]

            detail_label = "Selected code lines" if sel_mode == "code" else "Matched inside selection"
            target_lines = [
                f"Selection method: {sel_mode}",
                f"Element/Range label: {sel_label}" if sel_label else "",
                f"Tag: {sel_tag}" if sel_tag else "",
                f"CSS selector / location: {sel_selector}" if sel_selector else "",
                f"{detail_label}: {sel_summary}" if sel_summary else "",
                f"Visible text snippet: {sel_text}" if sel_text else "",
                f"Target HTML snippet:\n{sel_outer}" if sel_outer else "",
            ]
            target_block = "\n".join(line for line in target_lines if line)

            system_instruction = TARGETED_EDIT_SYSTEM_INSTRUCTION
            user_content = (
                f"ACTIVE FILE: {active_file}\n\n"
                f"CURRENT FILE HTML:\n{active_html}\n\n"
                f"SELECTED TARGET (edit ONLY this part in {active_file}):\n{target_block}\n\n"
                f"EDIT REQUEST:\n{prompt}\n\n"
                f"Return ONLY the complete updated {active_file} wrapped in "
                f"===FILE: {active_file}=== ... ===END_FILE===."
            )
            temperature = 0.25
        else:
            file_list_str = ", ".join(sorted(existing_files.keys()))
            project_dump = "\n\n".join(
                f"===FILE: {item['path']}===\n{item['content']}\n===END_FILE==="
                for item in _order_files(existing_files)
            )
            system_instruction = EDIT_SYSTEM_INSTRUCTION
            user_content = (
                f"PROJECT FILE LIST: {file_list_str}\n"
                f"ACTIVE FILE: {active_file}\n\n"
                f"PROJECT FILES:\n{project_dump}\n\n"
                f"EDIT REQUEST:\n{prompt}\n\n"
                "Return ONLY the created or modified files wrapped in "
                "===FILE: filename.html=== ... ===END_FILE===."
            )
            temperature = 0.35
    else:
        system_instruction = GENERATE_SYSTEM_INSTRUCTION
        user_content = (
            f"WEBSITE PROMPT:\n{prompt}\n\n"
            "Generate the complete multi-page HTML5 website using "
            "===FILE: filename.html=== ... ===END_FILE=== blocks now."
        )
        temperature = 0.72

    model_name = getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite")

    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=model_name,
            contents=user_content,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
            ),
        )
    except genai_errors.APIError as exc:
        logger.warning("Gemini API error: %s", exc)
        title, detail, http_status, retryable = _friendly_gemini_error(exc)
        return JsonResponse(
            {"error": title, "detail": detail, "retryable": retryable},
            status=http_status,
        )
    except Exception:
        logger.exception("Unexpected error while calling Gemini API")
        return JsonResponse(
            {
                "error": "Couldn't reach the AI service",
                "detail": "Something went wrong while connecting. Please try again shortly.",
                "retryable": True,
            },
            status=500,
        )

    raw_text = getattr(response, "text", None) or ""
    returned_files = parse_multi_file_response(
        raw_text,
        default_file=active_file if mode == "edit" else "index.html",
    )

    if not returned_files:
        return JsonResponse(
            {
                "error": "Incomplete response",
                "detail": "The AI didn't return usable page code this time. Please try again or rephrase slightly.",
                "retryable": True,
            },
            status=502,
        )

    if mode == "edit":
        merged_files = dict(existing_files)
        merged_files.update(returned_files)
        updated_paths = sorted(returned_files.keys())
        # If a brand new page was added, focus the newly added page
        new_pages = [p for p in updated_paths if p not in existing_files]
        if new_pages:
            next_active = new_pages[0]
        elif active_file in merged_files:
            next_active = active_file
        else:
            next_active = updated_paths[0]
    else:
        merged_files = returned_files
        updated_paths = sorted(returned_files.keys())
        next_active = "index.html" if "index.html" in merged_files else updated_paths[0]

    ordered = _order_files(merged_files)
    return JsonResponse(
        {
            "files": ordered,
            "updated_files": updated_paths,
            "active_file": next_active,
            "html": merged_files.get(next_active, ""),
        }
    )
