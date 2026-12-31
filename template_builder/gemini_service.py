"""Gemini API client wrapper and friendly error mapping for Webloom."""
import logging

from django.conf import settings
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

logger = logging.getLogger(__name__)


class GeminiServiceError(Exception):
    """Structured error carrying user-friendly title, detail, HTTP status, and retryable flag."""

    def __init__(self, title: str, detail: str, status: int = 502, retryable: bool = True):
        super().__init__(detail)
        self.title = title
        self.detail = detail
        self.status = status
        self.retryable = retryable


def get_gemini_api_key() -> str:
    """Read Gemini API key from Django settings (loaded from .env in settings.py)."""
    return str(getattr(settings, "GEMINI_API_KEY", "") or "").strip()


def friendly_gemini_error(exc) -> tuple:
    """Map Gemini SDK/API exceptions to clean, user-friendly (title, detail, status, retryable)."""
    status_code = getattr(exc, "code", None)
    raw_msg = f"{getattr(exc, 'message', '')} {exc}".lower()

    if status_code in (401, 403) or any(
        k in raw_msg for k in ("api_key_invalid", "invalid api key", "permission denied", "unauthenticated")
    ):
        return (
            "API key issue",
            "Your Gemini API key looks invalid or doesn't have permission. Double-check GEMINI_API_KEY in .env and restart the server.",
            status_code if isinstance(status_code, int) and 400 <= status_code < 600 else 401,
            False,
        )

    if status_code == 429 or any(
        k in raw_msg for k in ("quota", "rate limit", "resource_exhausted", "too many requests")
    ):
        return (
            "Usage limit reached",
            "You've reached the temporary rate limit or quota for the AI service. Please wait a moment and try again.",
            429,
            True,
        )

    if status_code == 404 or any(
        k in raw_msg for k in ("not found", "no longer available", "deprecated", "unsupported model")
    ):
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

    if status_code in (500, 502, 503) or any(
        k in raw_msg for k in ("overloaded", "unavailable", "internal error", "high demand")
    ):
        return (
            "Service temporarily busy",
            "The AI service is having a brief hiccup or high demand. Please try again in a few seconds.",
            503,
            True,
        )

    if status_code == 400 or any(
        k in raw_msg for k in ("token", "context length", "too large", "invalid argument", "payload")
    ):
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


def call_gemini_generate(
    api_key: str,
    model_name: str,
    system_instruction: str,
    user_content: str,
    temperature: float,
    timeout_ms: int = 90_000,
):
    """Call Gemini generate_content with timeout and structured error translation."""
    try:
        client_kwargs = {"api_key": api_key}
        if hasattr(types, "HttpOptions"):
            client_kwargs["http_options"] = types.HttpOptions(timeout=timeout_ms)
        client = genai.Client(**client_kwargs)
        return client.models.generate_content(
            model=model_name,
            contents=user_content,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
            ),
        )
    except genai_errors.APIError as exc:
        logger.warning("Gemini API error: %s", exc)
        title, detail, http_status, retryable = friendly_gemini_error(exc)
        raise GeminiServiceError(title, detail, status=http_status, retryable=retryable) from exc
    except TimeoutError as exc:
        logger.warning("Gemini API request timed out")
        raise GeminiServiceError(
            "Request timed out",
            "The AI took too long to respond this time. Please try again in a moment.",
            status=504,
            retryable=True,
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error while calling Gemini API")
        if "timeout" in str(exc).lower() or "timed out" in str(exc).lower():
            raise GeminiServiceError(
                "Request timed out",
                "The AI took too long to respond this time. Please try again in a moment.",
                status=504,
                retryable=True,
            ) from exc
        raise GeminiServiceError(
            "Couldn't reach the AI service",
            "Something went wrong while connecting. Please try again shortly.",
            status=500,
            retryable=True,
        ) from exc
