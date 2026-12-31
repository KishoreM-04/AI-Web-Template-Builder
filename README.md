# Webloom — AI Web Studio

A lightweight Django web studio powered by the Gemini API for generating, previewing, inspecting, and refining responsive **HTML5 + Tailwind CSS** websites right in your browser — with zero database setup required.

**Repository:** [github.com/KishoreM-04/AI-Web-Template-Builder](https://github.com/KishoreM-04/AI-Web-Template-Builder)  
**Live Deployment:** _Add your deployed URL here after deploying (e.g., Render)._

## Screenshots

> Add screenshots to a `docs/screenshots/` folder and link them below.
>
> | Desktop Studio | Responsive Mobile Preview | Standalone Export |
> | --- | --- | --- |
> | `docs/screenshots/desktop-studio.png` | `docs/screenshots/mobile-preview.png` | `docs/screenshots/export-menu.png` |

## Features

- **Single-Page by Default, Multi-Page on Request** — Generates a complete, responsive `index.html` with smooth anchor-linked sections (`#hero`, `#menu`, `#about`, `#contact`, etc.) by default. Only creates separate linked `.html` pages when you explicitly ask for multiple pages. Automatically names each project after the generated brand.
- **Built-In Starter Prompts** — One-click starter prompts for **Portfolio**, **Café**, **Restaurant**, **SaaS**, **E-commerce**, and an optional **Multi-page café**.
- **No Fabricated Business Facts** — System instructions explicitly forbid inventing ratings, star counts, customer reviews, prices, or opening hours — using clear placeholders (`[Rating]`, `[Customer review]`, `[Price]`, `[Opening Hours]`) unless you supply them.
- **Unified Projects & Prompt Sidebar (Mobile-Friendly)** — ChatGPT / Antigravity-style workspace with an expandable **Projects** switcher, search, rename, delete, Reset confirmation dialog, and a responsive mobile bottom tab bar (`Chat | Preview | Code | Projects`).
- **Live Responsive Preview (True Device Viewport)** — Sandboxed preview iframe (`sandbox="allow-scripts" referrerpolicy="no-referrer"`) renders at the selected device's real CSS width and height, scaling the device frame via `transform: scale()`. Covers Fluid, Ultrawide (`1920×1080`), Desktop, Laptop, Tablets (iPad Pro/Air/Mini, Surface Pro), Phones (iPhone 16 Pro Max → Compact `320px`, Pixel 8 Pro, Galaxy S24), custom `W × H`, and portrait/landscape rotation.
- **Hardened Iframe Security** — Both host and iframe validate `event.source`, allowed opaque/same origin, envelope tag, allowlisted message types, hex accent format, safe relative `.html` navigation links, and payload shapes before handling any `postMessage` event.
- **Targeted Visual, Freehand Lasso & Direct Text Editing** — **Interact**, **Pick** (single element), **Lasso** (freehand Samsung AI style), and **Text** (direct inline editing with zero AI call, matching on `textContent` and updating only edited text nodes so `<svg>` icons and child tags stay intact). Includes a dismissible first-time editing tip (reopenable from the help button).
- **Logos, Photos & Prompt Image Attachments** — Attach PNG, JPG, or WebP images (max 10 MB, compressed client-side) via the prompt box button, paste (`Ctrl+V`), drag-and-drop, the **Logos & Photos** modal, or by clicking **Replace image** directly on preview images. Only lightweight metadata (`assets/...` path, role, dimensions, name) is sent to Gemini — never raw bytes or base64 data URIs.
- **IDE-Style Inspect & Code** — File explorer sidebar, open tabs, syntax-highlighted line numbers, **Select Lines** for surgical AI edits, or direct raw HTML editing.
- **Background Execution, Queue, Real Progress & Cancel** — Keep switching projects or queueing follow-up prompts while Gemini runs. Shows real request stages, elapsed time, cold-start wake-up status, and a **Cancel/Stop** button that aborts the request and ignores late responses.
- **Version History, Restore, Regenerate & Retry** — One-click **Restore** creates a new version so no history is lost. **Regenerate** and **Retry** keep attached images, and **Regenerate** also reapplies later edit requests.
- **Strict All-or-Nothing Validation** — Rejects the entire AI response if any file is missing `===END_FILE===`, truncated (`MAX_TOKENS`), has unclosed `<script>`/`<style>`/`<!--` comments, empty `<body>`, or incomplete HTML. Never overwrites a working page.
- **Export & Standalone Offline CSS** — Export clean `.html` or `.zip` archives (with pages, scripts, internal relative links, and local `assets/`), or use the **Export menu** to download an **offline ZIP with standalone `styles.css`** (or `styles.css` directly) that strips external CDN scripts so exported pages render without an internet connection.
- **5 Built-In Studio Themes** — **Light**, **Obsidian** (dark), **Midnight**, **Paper**, and **Sage**.

## Project Structure

```text
Template_Builder/
├── build.sh                     # Production build script (pip install + collectstatic)
├── manage.py
├── requirements.txt
├── .env.example                 # Safe template with placeholders only (no secrets)
├── static/
│   ├── css/
│   │   └── studio.css           # Studio layout, 5 themes, IDE styles, animations & polish
│   └── js/
│       ├── config.js            # Themes, device presets, starter prompts & pure helpers
│       ├── export.js            # Artifact stripping, standalone CSS compiler & ZIP exporter
│       ├── storage.js           # IndexedDB persistence (projects, pages, versions, images)
│       ├── inspector.js         # Sandboxed iframe inspector & validated postMessage bridge
│       └── studio.js            # Main UI controller, editor, progress/queue & event bindings
├── templates/
│   └── index.html               # Django template shell loading static CSS & JS modules
└── template_builder/
    ├── __init__.py
    ├── asgi.py
    ├── gemini_service.py        # Gemini client wrapper & friendly error mapping
    ├── prompts.py               # System instructions & prompt builders
    ├── settings.py              # Loads .env, static config, secure DEBUG/SECRET_KEY & rate limits
    ├── tests.py                 # Automated unit & integration test suite
    ├── urls.py                  # /, /api/health/, and /api/generate/
    ├── validation.py            # Multi-file parser, HTML validator & base64 image stripping
    ├── views.py                 # HTTP views & per-IP sliding-window rate limiter
    └── wsgi.py
```

## Storage Mechanism

Webloom requires **no database or migrations** (`DATABASES = {}`):

- **Projects, pages, version history, and uploaded images** are persisted locally in the browser using **IndexedDB** (`webloom_studio_db` with `projects`, `images`, and `meta` stores). If IndexedDB is unavailable or quota fails, a warning banner notifies the user.
- **Theme preference and onboarding tip dismissal** are stored in `localStorage`.
- **Django sessions** use signed cookies (`django.contrib.sessions.backends.signed_cookies`).

## Installation & Quick Start

### 1. Create a virtual environment & install dependencies

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your own Gemini API key (from [Google AI Studio](https://aistudio.google.com/apikey)):

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

> **Important:** `DJANGO_DEBUG` defaults to `False`. For local development set `DJANGO_DEBUG=True` in `.env`; in production keep `DJANGO_DEBUG=False` and set a strong `DJANGO_SECRET_KEY`.

### 3. Run the development server

```bash
python manage.py runserver
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). No `migrate` step is required.

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | `""` | Google Gemini API key used by `google-genai`. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model name used for generation and edits. |
| `DJANGO_DEBUG` | No | `False` | Set `True` for local development; keep `False` in production. |
| `DJANGO_SECRET_KEY` | Required when `DEBUG=False` | Dev fallback only when `DEBUG=True` | Strong random secret key required in production. |
| `DJANGO_ALLOWED_HOSTS` | No | `127.0.0.1,localhost,.onrender.com` | Comma-separated allowed hosts. |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | No | `http://127.0.0.1:8000,http://localhost:8000,.onrender.com` | Comma-separated trusted CSRF origins. |
| `GENERATE_RATE_LIMIT_MAX` | No | `15` | Max `/api/generate/` requests per IP per window (`0` disables). |
| `GENERATE_RATE_LIMIT_WINDOW` | No | `60` | Sliding rate-limit window duration in seconds. |
| `DJANGO_TRUST_PROXY_HEADERS` | No | `False` | Set `True` behind a reverse proxy (e.g. Render) to read client IP from `X-Forwarded-For`. |

## API Endpoints

- **`GET /api/health/`** — Lightweight status endpoint (`{ ok, has_api_key, model_name }`) used to detect server wake-up.
- **`POST /api/generate/`** — CSRF-protected, per-IP rate-limited (`429` + `Retry-After`). Accepts `prompt`, `mode` (`"generate"` or `"edit"`), `files`, `active_file`, optional `selected_element`, and optional metadata-only `attached_images`. Returns `files`, `updated_files`, `active_file`, `html`, and `project_name`.

## Testing

The automated test suite in `template_builder/tests.py` covers:
- AI response parsing (single-page, multi-page, brand extraction, markdown fences)
- Incomplete, malformed, truncated, unclosed `<script>`/`<style>`/`<!--`, and partial multi-file response rejection
- Follow-up editing & targeted edits
- Regeneration & Retry (keeping attached images and applying later edits)
- Image preservation (base64 stripping/restoring + metadata-only forwarding)
- API error handling (`401`/`403`, `429`, `404`, `504` timeout, `503`, invalid JSON, empty prompt, missing key)
- Per-IP rate limiting (and `X-Forwarded-For` proxy header mode)
- `DEBUG=False` default & required `DJANGO_SECRET_KEY` enforcement
- Preview iframe security (`sandbox`, `referrerpolicy`, `isValidInspectorMessage`, iframe listener guards)
- Export functionality (ZIP CRC32, binary assets, standalone offline CSS extraction, artifact stripping)
- Architecture, starter presets, Reset confirmation, inline text editing, JS syntax, and safe `.env.example`

**Run tests (macOS / Linux):**
```bash
DJANGO_DEBUG=True python manage.py test template_builder
```

**Run tests (Windows PowerShell):**
```powershell
$env:DJANGO_DEBUG="True"
python manage.py test template_builder
```

*(Requires dependencies from `requirements.txt` including `whitenoise`, plus Node.js on `PATH` for the JavaScript tests.)*

## Production Deployment (Render)

- **Build command:** `./build.sh` (`pip install -r requirements.txt` and `python manage.py collectstatic --no-input`)
- **Start command:** `gunicorn template_builder.wsgi:application`
- **Production environment variables:** `GEMINI_API_KEY`, strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, `DJANGO_TRUST_PROXY_HEADERS=True`, and your domain in `DJANGO_ALLOWED_HOSTS` / `DJANGO_CSRF_TRUSTED_ORIGINS`.

## Known Limitations

- **Client-side storage only:** Projects and uploaded images live in the user's browser IndexedDB. Clearing browser site data or switching devices does not sync projects automatically — use **Export** to back up important sites.
- **In-memory rate limiting:** The per-IP limiter runs per server worker process and resets on server restart (for multi-instance production scaling, use a shared store like Redis).
- **Standalone offline CSS subset:** Offline CSS export compiles the core subset of Tailwind utility classes actually used in your generated pages plus custom `<style>` blocks; exotic or complex arbitrary Tailwind utilities may need manual tweaking when completely offline (the standard `.html`/`.zip` export keeps the full Tailwind CDN runtime).
- **Sandboxed preview origin:** `srcdoc` iframes without `allow-same-origin` have an opaque origin (`"null"`), so `postMessage` uses `targetOrigin: "*"` while strictly enforcing `event.source` and envelope/payload validation on both sides.

## Tech Stack

- **Backend:** Django, `google-genai`, `python-dotenv`, `gunicorn`, `whitenoise`
- **Frontend:** Vanilla JavaScript (modular files under `static/js/`), custom CSS themes (`static/css/studio.css`), Tailwind CSS (CDN), pure-JS ZIP & offline CSS exporters
- **Storage:** Browser IndexedDB (`webloom_studio_db`) + signed-cookie sessions
