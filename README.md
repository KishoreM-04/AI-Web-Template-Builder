# Webloom — AI Web Studio

A lightweight Django web studio powered by the Gemini API for generating, previewing, inspecting, and refining responsive **HTML5 + Tailwind CSS** websites right in your browser — with zero database setup required.

## Features

- **Single-Page by Default, Multi-Page on Request** — Generates a complete, responsive `index.html` with smooth anchor-linked sections (`#hero`, `#menu`, `#about`, `#contact`, etc.) by default. Only creates separate linked `.html` pages when you explicitly ask for multiple pages. Automatically names each project after the generated brand.
- **No Fabricated Business Facts** — System instructions explicitly tell the model never to invent ratings, star counts, customer reviews, prices, or opening hours — using clear placeholders (`[Rating]`, `[Customer review]`, `[Price]`, `[Opening Hours]`) unless you provide them.
- **Unified Projects & Prompt Sidebar (Mobile-Friendly)** — ChatGPT / Antigravity-style workspace with an expandable **Projects** switcher, search, rename, delete, and a responsive mobile bottom tab bar (`Chat | Preview | Code | Projects`). Asking to **Reset** a project always prompts for confirmation first.
- **Live Responsive Preview (True Device Viewport)** — The sandboxed preview iframe (`sandbox="allow-scripts"`) renders at the selected device's real CSS width and height, scaling the device frame via `transform: scale()`. Includes Fluid, Ultrawide (`1920×1080`), Desktop, Laptop, Tablets (iPad Pro/Air/Mini, Surface Pro), Phones (iPhone 16 Pro Max → Compact `320px`, Pixel 8 Pro, Galaxy S24), custom `W × H`, and portrait/landscape rotation.
- **Targeted Visual, Freehand Lasso & Direct Text Editing** — Switch preview modes between:
  - **Interact:** Scroll, test interactions, and navigate between generated pages.
  - **Pick:** Click any element to edit just that element.
  - **Lasso:** Draw freely around any area (Samsung AI style) to update just that region.
  - **Text:** Click text directly in the preview to edit inline with zero AI call. Matches on `textContent` (not `innerText`), updates only the edited text nodes, and preserves child tags and icons (such as `<svg>` and `<span>`).
  - Includes a dismissible first-time tip explaining **Pick** and **Lasso** (reopenable anytime from the help button).
- **Logos, Photos & Prompt Image Attachments** — Attach PNG, JPG, or WebP images (max 10 MB, compressed client-side) via the prompt box button, paste (`Ctrl+V`), drag-and-drop, the **Logos & Photos** modal, or by clicking **Replace image** directly on an image in the preview. Only lightweight metadata (`assets/...` path, role, dimensions, name) is sent to the AI — never image bytes or base64 data URIs. Images persist locally and export inside the `.zip` archive via relative paths.
- **IDE-Style Inspect & Code** — Browse pages via a file explorer sidebar and open tabs, with syntax-highlighted line numbers, **Select Lines** for surgical AI edits, or direct raw HTML editing.
- **Background Execution, Queue, Real Progress & Cancel** — Keep switching projects or queueing follow-up prompts while Gemini runs. Shows real request stages, elapsed time, cold-start wake-up status, and a **Cancel/Stop** button that aborts the request and ignores late responses.
- **Version History, Restore, Regenerate & Retry** — Every change creates a version. One-click **Restore** creates a new version so no history is lost. **Regenerate** and **Retry** keep attached images, and **Regenerate** also reapplies later edit requests.
- **Strict Validation & Friendly Errors** — Rejects the entire AI response if any returned file is missing `===END_FILE===`, truncated (`MAX_TOKENS`), or incomplete HTML, so a failed call never overwrites a working page. Handles rate limits, timeouts, network errors, and invalid output with plain messages and one-click **Retry**.
- **5 Built-In Studio Themes** — **Light**, **Obsidian** (dark), **Midnight**, **Paper**, and **Sage**.
- **One-Click Export** — Copy active page HTML, download individual `.html` files, or export projects (including local uploaded `assets/`) as a `.zip` archive generated client-side.
- **Zero Database Required (IndexedDB)** — Uses signed-cookie sessions and browser **IndexedDB** (`webloom_studio_db`) for projects, pages, version history, and uploaded images, with a warning banner if saving fails.

## Project Structure

```text
Template_Builder/
├── build.sh             # Production build script (install deps + collectstatic)
├── manage.py
├── requirements.txt
├── .env.example
├── template_builder/
│   ├── __init__.py
│   ├── asgi.py
│   ├── settings.py      # Loads .env, secure DEBUG/SECRET_KEY defaults, rate-limit config
│   ├── tests.py         # Automated tests for fixes, validation, rate limit, settings & JS
│   ├── urls.py          # /, /api/health/, and /api/generate/
│   ├── views.py         # Gemini generation/edits, strict multi-file parser, per-IP rate limit
│   └── wsgi.py
└── templates/
    └── index.html       # Complete single-file studio UI (HTML/CSS/JS)
```

## Quick Start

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

Create a `.env` file in the project root (or copy `.env.example` and replace values with your own):

```env
GEMINI_API_KEY=your-gemini-api-key-here

# For local development (DEBUG defaults to False)
DJANGO_DEBUG=True

# Optional overrides
# GEMINI_MODEL=gemini-3.5-flash-lite
# DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key-in-production
# DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost,.onrender.com
# DJANGO_CSRF_TRUSTED_ORIGINS=http://127.0.0.1:8000,http://localhost:8000,.onrender.com
# GENERATE_RATE_LIMIT_MAX=15
# GENERATE_RATE_LIMIT_WINDOW=60
# DJANGO_TRUST_PROXY_HEADERS=False
```

> **Note:** `DJANGO_DEBUG` defaults to `False`. When `DJANGO_DEBUG` is `False`, the server refuses to start unless `DJANGO_SECRET_KEY` is set to a strong, non-default secret key.

Get an API key from [Google AI Studio](https://aistudio.google.com/apikey).

### 3. Run the server

```bash
python manage.py runserver
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser. No `migrate` step is needed.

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

- **`GET /api/health/`**
  - Lightweight health endpoint used to detect server wake-up and API key presence (`{ ok, has_api_key, model_name }`).
- **`POST /api/generate/`** (CSRF-protected, per-IP rate-limited)
  - Returns HTTP `429` with `Retry-After` when a client IP exceeds the configured rate limit.
  - Accepts `prompt`, `mode` (`"generate"` or `"edit"`), `files`, `active_file`, optional `selected_element` (`element`, `lasso`, or `code`), and optional metadata-only `attached_images` (`[{ path, role, name, width, height }]`).
  - Validates all returned files strictly (all-or-nothing) and returns JSON with `files` (`[{ path, content }]`), `updated_files`, `active_file`, `html`, and `project_name`.

## Testing

Run the automated test suite (covers Reset confirmation, inline text editing preserving child tags/icons, Regenerate/Retry image and edit retention, all-or-nothing multi-file validation, per-IP rate limiting, placeholder content rules, `DEBUG`/`SECRET_KEY` enforcement, JS syntax, and image metadata forwarding):

```bash
DJANGO_DEBUG=True python manage.py test template_builder
```

On Windows PowerShell:

```powershell
$env:DJANGO_DEBUG="True"
python manage.py test template_builder
```

*(Note: Requires `requirements.txt` dependencies including `whitenoise` and Node.js on `PATH` for the JS checks.)*

## Production Deployment (e.g. Render)

- **Build command:** `./build.sh` (`pip install -r requirements.txt` and `python manage.py collectstatic --no-input`)
- **Start command:** `gunicorn template_builder.wsgi:application`
- **Recommended environment variables:**
  - `GEMINI_API_KEY` — your Gemini API key
  - `DJANGO_SECRET_KEY` — a strong random secret value
  - `DJANGO_DEBUG=False`
  - `DJANGO_TRUST_PROXY_HEADERS=True` (so per-IP rate limiting reads the real client IP behind the proxy)
  - `DJANGO_ALLOWED_HOSTS` / `DJANGO_CSRF_TRUSTED_ORIGINS` — include your deployed domain

## Usage Tips

- **Projects & queuing:** Create or switch projects from the left sidebar (or **Projects** tab on mobile). While a task runs in the background, you can switch projects or submit another prompt to queue it.
- **Pick, Lasso & Text edit:** Use **Pick** to edit one element, **Lasso** to draw freely around a region, or **Text** to click and edit text inline without calling the AI (icons and child tags stay intact).
- **Replace or attach images:** Click/hover an image in **Interact** mode to replace it immediately, use **Logos & Photos** for project-wide uploads, or attach/paste/drop images into the prompt composer.
- **Edit specific code lines:** Open **Inspect & Code**, click a filename in the Explorer, and click or drag line numbers to select a range for targeted AI edits — or switch to **Edit** to modify HTML directly and click **Save**.
- **Navigate multi-page sites:** In **Interact** mode, clicking relative links (like `about.html`) switches pages inside the preview automatically.

## Tech Stack

- **Backend:** Django, `google-genai`, `python-dotenv`, `gunicorn`, `whitenoise`
- **Frontend:** Vanilla JavaScript, Tailwind CSS (CDN), Inter & JetBrains Mono fonts, client-side ZIP export
- **Storage:** Browser IndexedDB (`webloom_studio_db`) for projects, pages, version history, and uploaded images (no database required)
