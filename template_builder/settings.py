"""
Django settings for template_builder project.
Configured to run cleanly with zero database migrations required.
"""
import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from .env in project root
load_dotenv(BASE_DIR / ".env")

DEBUG = os.getenv("DJANGO_DEBUG", "False").lower() in ("1", "true", "yes")

_INSECURE_DEV_SECRET_KEY = "django-insecure-local-dev-change-me-webloom-template-builder"
_env_secret_key = os.getenv("DJANGO_SECRET_KEY", "").strip()

if not DEBUG:
    if not _env_secret_key or _env_secret_key == _INSECURE_DEV_SECRET_KEY:
        raise ImproperlyConfigured(
            "DJANGO_SECRET_KEY must be set to a strong, non-default secret value when DJANGO_DEBUG is False."
        )
    SECRET_KEY = _env_secret_key
else:
    SECRET_KEY = _env_secret_key or _INSECURE_DEV_SECRET_KEY

# Per-IP rate limiting for /api/generate/ (in-memory sliding window)
GENERATE_RATE_LIMIT_MAX = int(os.getenv("GENERATE_RATE_LIMIT_MAX", "15"))
GENERATE_RATE_LIMIT_WINDOW = int(os.getenv("GENERATE_RATE_LIMIT_WINDOW", "60"))
TRUST_PROXY_HEADERS = os.getenv("DJANGO_TRUST_PROXY_HEADERS", "False").lower() in ("1", "true", "yes")

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost,.onrender.com").split(",")
    if host.strip()
]

CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "http://127.0.0.1:8000,http://localhost:8000,.onrender.com").split(",")
    if origin.strip()
]

# Gemini API configuration loaded from .env
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

# Minimal apps — no database-backed auth/admin models required
INSTALLED_APPS = [
    "django.contrib.sessions",
    "django.contrib.staticfiles",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "template_builder.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": False,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
            ],
        },
    },
]

WSGI_APPLICATION = "template_builder.wsgi.application"
ASGI_APPLICATION = "template_builder.asgi.application"

# No database or migrations required
DATABASES = {}

# Store session data in signed cookies instead of a database table
SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"

CSRF_COOKIE_SAMESITE = "Lax"

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
