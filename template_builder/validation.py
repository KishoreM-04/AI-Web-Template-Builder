"""Parsing, sanitization, and strict HTML validation helpers for Webloom."""
import re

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

DATA_URI_IMAGE_RE = re.compile(
    r"data:image/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+",
    flags=re.IGNORECASE,
)

_SCRIPT_OPEN_RE = re.compile(r"<script(?:\s[^>]*)?>", flags=re.IGNORECASE)
_SCRIPT_CLOSE_RE = re.compile(r"</script\s*>", flags=re.IGNORECASE)
_STYLE_OPEN_RE = re.compile(r"<style(?:\s[^>]*)?>", flags=re.IGNORECASE)
_STYLE_CLOSE_RE = re.compile(r"</style\s*>", flags=re.IGNORECASE)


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
            brand = re.split(r"\s*[—–|\-:]\s*", raw_title)[0].strip()
            if 2 <= len(brand) <= 44 and brand.lower() not in ("home", "index", "document", "landing page", "untitled"):
                return brand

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
    """Convert an arbitrary file label into a safe lowercase .html filename."""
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


def is_complete_html(html: str) -> bool:
    """Return True if HTML looks like a complete, balanced, non-truncated document."""
    text = (html or "").strip()
    if len(text) < 40:
        return False
    low = text.lower()
    has_open = ("<html" in low) or ("<body" in low)
    has_close = ("</html>" in low) or ("</body>" in low)
    if not (has_open and has_close):
        return False
    if "<html" in low and "</html>" not in low:
        return False
    if "<body" in low and "</body>" not in low:
        return False
    if ANY_DELIM_RE.search(text):
        return False

    # Reject unclosed HTML comments
    last_comment_open = text.rfind("<!--")
    if last_comment_open != -1 and text.find("-->", last_comment_open) == -1:
        return False

    # Reject unclosed <script> or <style> blocks
    if len(_SCRIPT_OPEN_RE.findall(text)) != len(_SCRIPT_CLOSE_RE.findall(text)):
        return False
    if len(_STYLE_OPEN_RE.findall(text)) != len(_STYLE_CLOSE_RE.findall(text)):
        return False

    # Reject empty/stub body
    body_match = re.search(r"<body[^>]*>([\s\S]*?)</body>", text, flags=re.IGNORECASE)
    if body_match and not body_match.group(1).strip():
        return False

    return True


def is_truncated_response(response) -> bool:
    """Detect whether Gemini stopped early due to token limits."""
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        reason = str(getattr(cand, "finish_reason", "") or "").upper()
        if "MAX_TOKENS" in reason or "LENGTH" in reason:
            return True
    return False


def strip_data_uri_images(files_dict: dict) -> tuple:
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


def restore_data_uri_images(files_dict: dict, restored_map: dict) -> dict:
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
    delimiters, or fails is_complete_html(), reject the ENTIRE response by returning {}.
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
            if ANY_DELIM_RE.search(raw_content) or ANY_DELIM_RE.search(trailing):
                return {}
            fname = sanitize_filename(hdr.group(1), fallback=default_file)
            content = clean_html_response(raw_content)
            if not is_complete_html(content):
                return {}
            files[fname] = content
        return files

    if ANY_DELIM_RE.search(text):
        return {}

    single = clean_html_response(text)
    if is_complete_html(single):
        return {sanitize_filename(default_file): single}

    return {}


def normalize_incoming_files(payload: dict) -> tuple:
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


def order_files(files_dict: dict) -> list:
    """Return [{path, content}] with index.html first, then alphabetical."""
    keys = sorted(files_dict.keys(), key=lambda k: (0 if k == "index.html" else 1, k))
    return [{"path": k, "content": files_dict[k]} for k in keys]
