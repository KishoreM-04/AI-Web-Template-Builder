"""HTTP views and per-IP rate limiting for the Webloom AI Web Studio."""
from collections import deque
import json
import math
import threading
import time

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from google import genai  # re-exported for backwards-compatible test patching

from .gemini_service import (
    GeminiServiceError,
    call_gemini_generate,
    friendly_gemini_error as _friendly_gemini_error,
    get_gemini_api_key as _get_gemini_api_key,
)
from .prompts import (
    EDIT_SYSTEM_INSTRUCTION,
    GENERATE_SYSTEM_INSTRUCTION,
    TARGETED_EDIT_SYSTEM_INSTRUCTION,
    build_attached_assets_block,
    build_generation_request,
)
from .validation import (
    ANY_DELIM_RE,
    DATA_URI_IMAGE_RE,
    END_FILE_RE,
    FILE_HEADER_RE,
    PROJECT_NAME_RE,
    clean_html_response,
    extract_project_name,
    is_complete_html as _is_complete_html,
    is_truncated_response as _is_truncated_response,
    normalize_incoming_files as _normalize_incoming_files,
    order_files as _order_files,
    parse_multi_file_response,
    restore_data_uri_images as _restore_data_uri_images,
    sanitize_filename,
    strip_data_uri_images as _strip_data_uri_images,
)

__all__ = [
    "index",
    "health_check",
    "generate_template",
    "GENERATE_SYSTEM_INSTRUCTION",
    "EDIT_SYSTEM_INSTRUCTION",
    "TARGETED_EDIT_SYSTEM_INSTRUCTION",
    "parse_multi_file_response",
    "extract_project_name",
    "sanitize_filename",
    "clean_html_response",
    "_is_complete_html",
    "_is_truncated_response",
    "_strip_data_uri_images",
    "_restore_data_uri_images",
    "_friendly_gemini_error",
    "_reset_rate_limit_state",
    "genai",
]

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
    attached_block = build_attached_assets_block(payload.get("attached_images"))
    system_instruction, user_content, temperature = build_generation_request(
        mode=mode,
        prompt=prompt,
        ai_files=ai_files,
        active_file=active_file,
        selected_element=payload.get("selected_element"),
        attached_block=attached_block,
    )

    model_name = getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite")

    try:
        response = call_gemini_generate(
            api_key=api_key,
            model_name=model_name,
            system_instruction=system_instruction,
            user_content=user_content,
            temperature=temperature,
        )
    except GeminiServiceError as exc:
        return JsonResponse(
            {"error": exc.title, "detail": exc.detail, "retryable": exc.retryable},
            status=exc.status,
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
