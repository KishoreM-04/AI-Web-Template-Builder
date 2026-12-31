"""Views for the Webloom AI Web Studio (multi-page & targeted editing)."""
from collections import deque
import json
import logging
import math
import os
import re
import threading
import time

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

logger = logging.getLogger(__name__)

GENERATE_SYSTEM_INSTRUCTION = """You are an expert frontend designer and web developer building crisp, responsive HTML5 + Tailwind CSS websites.

OUTPUT FORMAT (STRICT — NO EXCEPTIONS):
Start with an optional project brand name line, then wrap every generated HTML file in these exact delimiters:
===PROJECT_NAME: Brand Name===
===FILE: index.html===
<!DOCTYPE html>
...
</html>
===END_FILE===

Replace "Brand Name" with the short, authentic brand or website name (2–4 words, e.g. "Malabar Crust", "Kova Roasters", "Northstar").

SINGLE-PAGE BY DEFAULT (STRICT):
1. Generate a SINGLE, complete, self-contained responsive `index.html` by default, with clean anchor-linked sections (e.g., for a bakery: `#hero`, `#menu`, `#about`, `#contact`, `#footer`) and smooth scrolling (`scroll-behavior: smooth`).
2. ONLY create multiple separate `.html` files (e.g., `index.html`, `about.html`, `menu.html`, `contact.html`) when the user EXPLICITLY asks for multiple pages / separate pages (e.g. "multi-page", "4 separate pages", "separate about and contact pages").
3. If generating multiple pages, give ALL pages the exact same cohesive visual identity, color palette, Google Fonts, header/navbar, and footer, connected via clean relative links (`href="index.html"`, `href="about.html"`, etc.) with the active page highlighted.

MOBILE HEADER, TYPOGRAPHY & RESPONSIVE RULES (MANDATORY):
1. Mobile header must NEVER clip or overflow on 320px–430px screens:
   - Keep the logo mark strictly circular/square with fixed width and height and `flex-shrink: 0` (e.g., `class="h-9 w-9 shrink-0 rounded-full object-cover aspect-square"` or fixed `w-9 h-9 shrink-0 rounded-full`).
   - Keep the brand name on ONE line (`whitespace-nowrap shrink-0` or `truncate min-w-0`), never wrapping awkwardly or pushing the menu button off-screen.
   - Hide or compact any tagline/subtitle below the brand name on small screens (`hidden sm:block`).
   - Keep the desktop nav links `hidden md:flex` and use a crisp hamburger menu toggle button (`shrink-0 md:hidden`) on mobile.
2. Headlines MUST use fluid `clamp()` sizing (e.g., `style="font-size: clamp(2rem, 6vw, 4.25rem); line-height: 1.08;"` or Tailwind `text-[clamp(2rem,6vw,4.25rem)] leading-[1.08]`) so hero titles scale gracefully from 320px to 1920px+.
3. Long body paragraphs MUST be left-aligned on mobile (`text-left` or `text-left md:text-center` if centered on desktop) for comfortable reading.
4. ALL buttons and CTA links MUST keep their labels on a SINGLE line at 375px and wider (`whitespace-nowrap shrink-0 inline-flex items-center justify-center`).
5. Include `overflow-x: hidden` on `html, body` and guarantee zero horizontal overflow from 320px mobile to 1920px+ desktop.

QUALITY RULES:
1. Do NOT output markdown code fences (no ```html or ```), prose, or explanations outside the delimiters.
2. Every HTML file must be complete from `<!DOCTYPE html>` to `</html>`, including `<script src="https://cdn.tailwindcss.com"></script>` and cohesive Google Fonts in `<head>`.
3. Use crisp inline SVGs and/or reliable Unsplash photo URLs (`https://images.unsplash.com/photo-...`) when photography helps. Never use broken local asset paths.
4. Include a minimal vanilla `<script>` before `</body>` for interactions (mobile menu toggle, smooth scroll, FAQ accordion, form feedback message).
5. Give main sections clear semantic `id` attributes (e.g., `id="hero"`, `id="menu"`, `id="features"`, `id="about"`, `id="testimonials"`, `id="pricing"`, `id="faq"`, `id="contact"`, `id="footer"`).
6. NEVER invent ratings, star counts, customer reviews, prices, or opening hours. Unless the user explicitly provides them in the prompt, use clear placeholders such as `[Rating]`, `[Customer review]`, `[Price]`, and `[Opening Hours]`."""

EDIT_SYSTEM_INSTRUCTION = """You are an expert frontend developer editing an HTML5/Tailwind CSS website project.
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

If the user explicitly changes the brand/website name, also include:
===PROJECT_NAME: New Brand Name===

EDITING RULES:
1. Do NOT output markdown code fences (no ```html or ```), diffs, summaries, or conversational text.
2. Keep `<script src="https://cdn.tailwindcss.com"></script>` and Google Fonts intact in every returned file.
3. For normal single-page sites, add new sections inside `index.html` with anchor links in the navbar/footer. Only create a new separate `.html` file if the user explicitly asks for a separate page (e.g., "add a separate contact page" or "make pricing its own page"), and update navbar/footer links across existing pages to point to it.
4. If the user asks to modify the current page, return the updated ACTIVE FILE while leaving untouched pages out (the studio preserves omitted pages verbatim).
5. When applying a global theme/brand/header/footer change across a multi-page site, update and return ALL affected files so the entire website stays consistent.
6. Preserve mobile polish on every edit: circular fixed-size logo (`shrink-0`), single-line brand name, tagline hidden on small screens (`hidden sm:block`), `clamp()` headlines, left-aligned long paragraphs on mobile, and single-line buttons (`whitespace-nowrap`).
7. NEVER invent ratings, star counts, customer reviews, prices, or opening hours. Unless the user explicitly provides them, use clear placeholders such as `[Rating]`, `[Customer review]`, `[Price]`, and `[Opening Hours]`."""

TARGETED_EDIT_SYSTEM_INSTRUCTION = """You are an expert frontend developer making a surgical, targeted edit to ONE selected part of a single file inside an HTML5/Tailwind CSS website project.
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
4. Keep `<script src="https://cdn.tailwindcss.com"></script>`, Google Fonts, and all existing scripts intact.
5. Keep buttons `whitespace-nowrap`, logos circular/`shrink-0`, and mobile layout unclipped when touching headers/buttons/headlines.
6. NEVER invent ratings, star counts, customer reviews, prices, or opening hours. Unless the user explicitly provides them, use clear placeholders such as `[Rating]`, `[Customer review]`, `[Price]`, and `[Opening Hours]`."""

FILE_HEADER_RE = re.compile(
    r"===\s*FILE:\s*([^\n=]+?)\s*===",
    flags=re.IGNORECASE,
)

END_FILE_RE = re.compile(
    r"===\s*END_FILE\s*===",
    flags=re.IGNORECASE,
)

ANY_DELIM_RE = re.compile(
    r"===\s*(?:file:|end_file)",
    flags=re.IGNORECASE,
)

PROJECT_NAME_RE = re.compile(
    r"===\s*PROJECT_NAME:\s*([^\n=]+?)\s*===",
    flags=re.IGNORECASE,
)

_RATE_LIMIT_LOCK = threading.Lock()
_RATE_LIMIT_BUCKETS = {}


def _get_client_ip(request) -> str:
    """Return client IP for per-IP rate limiting."""
    if getattr(settings, "TRUST_PROXY_HEADERS", False):
        xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if xff:
            first = xff.split(",")[0].strip()
            if first:
                return first
    return (request.META.get("REMOTE_ADDR") or "unknown").strip() or "unknown"


def _check_rate_limit(ip: str) -> tuple:
    """Sliding-window in-memory rate limiter. Returns (allowed, retry_after_seconds)."""
    try:
        max_reqs = int(getattr(settings, "GENERATE_RATE_LIMIT_MAX", 15))
    except (TypeError, ValueError):
        max_reqs = 15
    try:
        window_sec = int(getattr(settings, "GENERATE_RATE_LIMIT_WINDOW", 60))
    except (TypeError, ValueError):
        window_sec = 60

    if max_reqs <= 0 or window_sec <= 0:
        return True, 0

    now = time.monotonic()
    cutoff = now - window_sec

    with _RATE_LIMIT_LOCK:
        # Opportunistically prune stale IP buckets
        if len(_RATE_LIMIT_BUCKETS) > 1000:
            stale_keys = [k for k, dq in _RATE_LIMIT_BUCKETS.items() if not dq or dq[-1] <= cutoff]
            for k in stale_keys:
                _RATE_LIMIT_BUCKETS.pop(k, None)

        bucket = _RATE_LIMIT_BUCKETS.get(ip)
        if bucket is None:
            bucket = deque()
            _RATE_LIMIT_BUCKETS[ip] = bucket

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= max_reqs:
            retry_after = max(1, int(math.ceil(bucket[0] + window_sec - now)))
            return False, retry_after

        bucket.append(now)
        return True, 0


def _reset_rate_limit_state():
    """Clear in-memory rate limit buckets (used by tests)."""
    with _RATE_LIMIT_LOCK:
        _RATE_LIMIT_BUCKETS.clear()


def extract_project_name(raw_text: str, files_dict: dict) -> str:
    """Extract the generated brand/project name from delimiter or HTML <title>."""
    m = PROJECT_NAME_RE.search(raw_text or "")
    if m:
        candidate = re.sub(r"\s+", " ", m.group(1)).strip(" `'\".-—|:")
        if 2 <= len(candidate) <= 48:
            return candidate

    index_html = (files_dict or {}).get("index.html") or next(iter((files_dict or {}).values()), "")
    if index_html:
        title_m = re.search(r"<title[^>]*>([\s\S]*?)</title>", index_html, flags=re.IGNORECASE)
        if title_m:
            raw_title = re.sub(r"<[^>]+>", "", title_m.group(1))
            raw_title = re.sub(r"\s+", " ", raw_title).strip()
            # Split common separators like "Malabar Crust — Artisan Bakery"
            brand = re.split(r"\s*[—–|\-:]\s*", raw_title)[0].strip()
            if 2 <= len(brand) <= 44 and brand.lower() not in ("home", "index", "document", "landing page", "untitled"):
                return brand

        # Fallback: navbar brand anchor text
        brand_m = re.search(
            r"<header[\s\S]*?<a[^>]*>([\s\S]*?)</a>",
            index_html,
            flags=re.IGNORECASE,
        )
        if brand_m:
            txt = re.sub(r"<[^>]+>", " ", brand_m.group(1))
            txt = re.sub(r"\s+", " ", txt).strip()
            if 2 <= len(txt) <= 40 and txt.lower() not in ("home", "menu", "about", "contact"):
                return txt

    return ""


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


def _is_complete_html(html: str) -> bool:
    """Return True if HTML looks like a complete, non-truncated document."""
    text = (html or "").strip()
    if len(text) < 40:
        return False
    low = text.lower()
    has_open = ("<html" in low) or ("<body" in low)
    has_close = ("</html>" in low) or ("</body>" in low)
    if "<html" in low and "</html>" not in low:
        return False
    if "<body" in low and "</body>" not in low:
        return False
    has_stray_delim = ("===file:" in low) or ("===end_file" in low)
    return has_open and has_close and not has_stray_delim


def _is_truncated_response(response) -> bool:
    """Detect whether Gemini stopped early due to token limits."""
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        reason = str(getattr(cand, "finish_reason", "") or "").upper()
        if "MAX_TOKENS" in reason or "LENGTH" in reason:
            return True
    return False


DATA_URI_IMAGE_RE = re.compile(r'data:image/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+', flags=re.IGNORECASE)


def _strip_data_uri_images(files_dict: dict) -> tuple:
    """Replace any embedded base64 data URIs with placeholders before calling AI."""
    restored_map = {}
    cleaned = {}
    counter = 0

    def _sub(match):
        nonlocal counter
        counter += 1
        token = f"__WEBLOOM_INLINE_IMG_{counter}__"
        restored_map[token] = match.group(0)
        return token

    for path, html in files_dict.items():
        cleaned[path] = DATA_URI_IMAGE_RE.sub(_sub, html or "")
    return cleaned, restored_map


def _restore_data_uri_images(files_dict: dict, restored_map: dict) -> dict:
    """Restore any stripped base64 placeholders back into returned HTML files."""
    if not restored_map:
        return files_dict
    out = {}
    for path, html in files_dict.items():
        cur = html or ""
        for token, uri in restored_map.items():
            if token in cur:
                cur = cur.replace(token, uri)
        out[path] = cur
    return out


def parse_multi_file_response(raw_text: str, default_file: str = "index.html") -> dict:
    """Parse ===FILE: name=== ... ===END_FILE=== blocks strictly (all-or-nothing).

    If ANY returned file block is unclosed, missing ===END_FILE===, contains stray
    delimiters, or fails _is_complete_html(), reject the ENTIRE response by returning {}.
    """
    text = (raw_text or "").strip()
    if not text:
        return {}

    headers = list(FILE_HEADER_RE.finditer(text))
    if headers:
        files = {}
        for idx, hdr in enumerate(headers):
            block_end = headers[idx + 1].start() if idx + 1 < len(headers) else len(text)
            body = text[hdr.end() : block_end]
            end_match = END_FILE_RE.search(body)
            if not end_match:
                return {}
            raw_content = body[: end_match.start()]
            trailing = body[end_match.end() :]
            # Reject stray file/end delimiters inside content or between blocks
            if ANY_DELIM_RE.search(raw_content) or ANY_DELIM_RE.search(trailing):
                return {}
            fname = sanitize_filename(hdr.group(1), fallback=default_file)
            content = clean_html_response(raw_content)
            if not _is_complete_html(content):
                return {}
            files[fname] = content
        return files

    # Reject malformed delimiter fragments if no valid ===FILE: ...=== header matched
    if ANY_DELIM_RE.search(text):
        return {}

    # Fallback: model returned a single HTML document directly
    single = clean_html_response(text)
    if _is_complete_html(single):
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


def health_check(request):
    """Lightweight health endpoint used to detect server wake-up / connectivity."""
    return JsonResponse(
        {
            "ok": True,
            "has_api_key": bool(_get_gemini_api_key()),
            "model_name": getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite"),
        }
    )


def generate_template(request):
    """Generate a multi-page website or edit files/targets via Gemini."""
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed. Use POST."}, status=405)

    client_ip = _get_client_ip(request)
    allowed, retry_after = _check_rate_limit(client_ip)
    if not allowed:
        resp = JsonResponse(
            {
                "error": "Too many requests",
                "detail": f"Rate limit reached. Please wait {retry_after} second(s) and try again.",
                "retryable": True,
                "retry_after": retry_after,
            },
            status=429,
        )
        resp["Retry-After"] = str(retry_after)
        return resp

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

    # Never send embedded base64 image payloads to the AI model
    ai_files, stripped_image_map = _strip_data_uri_images(existing_files)

    # Lightweight metadata only (NO image bytes / base64 ever sent to Gemini)
    raw_attached = payload.get("attached_images")
    attached_lines = []
    if isinstance(raw_attached, list):
        for item in raw_attached[:8]:
            if not isinstance(item, dict):
                continue
            rel_path = str(item.get("path") or "").strip().replace("\\", "/")
            if not re.fullmatch(r"assets/[a-z0-9._-]+\.(png|jpg|jpeg|webp)", rel_path, flags=re.IGNORECASE):
                continue
            role = "logo" if str(item.get("role") or "").lower() == "logo" else "photo"
            label = re.sub(r"[\r\n<>]", " ", str(item.get("name") or "")).strip()[:80]
            dims = ""
            try:
                w = int(item.get("width") or 0)
                h = int(item.get("height") or 0)
                if w > 0 and h > 0:
                    dims = f" ({w}x{h})"
            except (TypeError, ValueError):
                dims = ""
            attached_lines.append(f'- src="{rel_path}" role={role}{dims} name="{label}"')

    attached_block = ""
    if attached_lines:
        attached_block = (
            "\n\nUSER-UPLOADED LOCAL ASSETS (use these EXACT relative src paths in the HTML — do NOT alter or replace them with Unsplash URLs):\n"
            + "\n".join(attached_lines)
            + "\n- For role=logo: place it in the navbar/header (and footer if appropriate) as a crisp circular/square fixed-size logo (`h-9 w-9 shrink-0 rounded-full object-cover aspect-square`)."
            + "\n- For role=photo: place each photo naturally in the hero, menu, gallery, about, or matching section requested by the user using `object-cover`."
        )

    if mode == "edit":
        selected_element = payload.get("selected_element")
        if isinstance(selected_element, dict) and (
            selected_element.get("outer_html")
            or selected_element.get("selector")
            or selected_element.get("label")
        ):
            active_html = ai_files.get(active_file, "")
            sel_label = str(selected_element.get("label") or "").strip()[:160]
            sel_selector = str(selected_element.get("selector") or "").strip()[:300]
            sel_mode = str(selected_element.get("selection_mode") or "element").strip()[:20]
            sel_tag = str(selected_element.get("tag") or "").strip()[:40]
            sel_text = str(selected_element.get("text_preview") or "").strip()[:500]
            sel_outer = DATA_URI_IMAGE_RE.sub(
                "__INLINE_IMAGE_OMITTED__",
                str(selected_element.get("outer_html") or "").strip()[:12000],
            )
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
                f"EDIT REQUEST:\n{prompt}{attached_block}\n\n"
                f"Return ONLY the complete updated {active_file} wrapped in "
                f"===FILE: {active_file}=== ... ===END_FILE===."
            )
            temperature = 0.25
        else:
            file_list_str = ", ".join(sorted(ai_files.keys()))
            project_dump = "\n\n".join(
                f"===FILE: {item['path']}===\n{item['content']}\n===END_FILE==="
                for item in _order_files(ai_files)
            )
            system_instruction = EDIT_SYSTEM_INSTRUCTION
            user_content = (
                f"PROJECT FILE LIST: {file_list_str}\n"
                f"ACTIVE FILE: {active_file}\n\n"
                f"PROJECT FILES:\n{project_dump}\n\n"
                f"EDIT REQUEST:\n{prompt}{attached_block}\n\n"
                "Return ONLY the created or modified files wrapped in "
                "===FILE: filename.html=== ... ===END_FILE===."
            )
            temperature = 0.35
    else:
        system_instruction = GENERATE_SYSTEM_INSTRUCTION
        user_content = (
            f"WEBSITE PROMPT:\n{prompt}{attached_block}\n\n"
            "Generate a single complete responsive index.html with anchor-linked sections by default "
            "(only create multiple .html files if the user explicitly asks for multiple/separate pages). "
            "Include ===PROJECT_NAME: Brand Name=== before ===FILE: index.html=== ... ===END_FILE===."
        )
        temperature = 0.72

    model_name = getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite")

    try:
        client_kwargs = {"api_key": api_key}
        if hasattr(types, "HttpOptions"):
            client_kwargs["http_options"] = types.HttpOptions(timeout=90_000)
        client = genai.Client(**client_kwargs)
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
    except TimeoutError:
        logger.warning("Gemini API request timed out")
        return JsonResponse(
            {
                "error": "Request timed out",
                "detail": "The AI took too long to respond this time. Please try again in a moment.",
                "retryable": True,
            },
            status=504,
        )
    except Exception as exc:
        logger.exception("Unexpected error while calling Gemini API")
        if "timeout" in str(exc).lower() or "timed out" in str(exc).lower():
            return JsonResponse(
                {
                    "error": "Request timed out",
                    "detail": "The AI took too long to respond this time. Please try again in a moment.",
                    "retryable": True,
                },
                status=504,
            )
        return JsonResponse(
            {
                "error": "Couldn't reach the AI service",
                "detail": "Something went wrong while connecting. Please try again shortly.",
                "retryable": True,
            },
            status=500,
        )

    if _is_truncated_response(response):
        return JsonResponse(
            {
                "error": "Response was cut off",
                "detail": "The generated page exceeded the response limit and was incomplete. Your previous page was kept safe—please try again or ask for a smaller change.",
                "retryable": True,
            },
            status=502,
        )

    raw_text = getattr(response, "text", None) or ""
    returned_files = parse_multi_file_response(
        raw_text,
        default_file=active_file if mode == "edit" else "index.html",
    )
    returned_files = _restore_data_uri_images(returned_files, stripped_image_map)

    if not returned_files:
        return JsonResponse(
            {
                "error": "Incomplete or invalid response",
                "detail": "The AI didn't return a complete, valid HTML page. Your previous page was kept safe—please try again.",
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
    project_name = extract_project_name(raw_text, merged_files)
    return JsonResponse(
        {
            "files": ordered,
            "updated_files": updated_paths,
            "active_file": next_active,
            "html": merged_files.get(next_active, ""),
            "project_name": project_name,
        }
    )
