# Webloom — AI Web Studio

A lightweight Django web studio powered by the Gemini API for generating, previewing, inspecting, and refining responsive **multi-page HTML5 + Tailwind CSS** websites right in your browser — with zero database setup required.

## Features

- **Multi-Page Website Generation** — Generates cohesive, linked HTML pages (`index.html`, `about.html`, `contact.html`, etc.) with shared navigation, fonts, and color palettes. Add new pages anytime through chat.
- **Unified Projects & Prompt Sidebar** — ChatGPT / Antigravity-style single sidebar with an expandable **Projects** accordion. Create, search, rename, delete, and switch between isolated projects (each with its own pages and version history, persisted in `localStorage`).
- **Live Responsive Preview** — Preview across fluid width, Ultrawide (`1920×1080`), Desktop, Laptop, Tablets (iPad Pro/Air/Mini, Surface Pro), Phones (iPhone 16 Pro Max → Compact `320px`, Pixel 8 Pro, Galaxy S24), and custom `W × H` dimensions, with portrait/landscape rotation and auto Fit/100% zoom.
- **Targeted Visual & Freehand Lasso Editing** — Switch preview modes between:
  - **Interact:** Scroll, click links between pages, and test interactions normally.
  - **Pick:** Click any element to edit only that element.
  - **Lasso:** Draw freely around any area (Samsung AI style) to highlight and update just that part.
- **IDE-Style Inspect & Code** — Browse pages from a file explorer sidebar and open file tabs, syntax-highlighted line numbers, **Select Lines** (click, `Shift+Click`, or drag line numbers) for targeted AI edits, or **Edit** directly and save.
- **Non-Blocking Generation & AI Reveal** — Keep exploring pages, resizing viewports, or inspecting code while Gemini works; updated pages sweep in from top to bottom once ready.
- **5 Built-In Studio Themes** — Switch between **Light**, **Obsidian** (dark), **Midnight**, **Paper**, and **Sage**.
- **One-Click Export** — Copy active page HTML, download individual `.html` files, or export multi-page projects as a `.zip` archive (generated client-side).
- **Zero Database Required** — Uses signed-cookie sessions and browser `localStorage`, so there are no migrations to run.

## Project Structure

```text
Template_Builder/
├── manage.py
├── requirements.txt
├── .env.example
├── template_builder/
│   ├── __init__.py
│   ├── asgi.py
│   ├── settings.py      # Loads .env, GEMINI_API_KEY & GEMINI_MODEL (no DB)
│   ├── urls.py          # / and /api/generate/
│   ├── views.py         # Gemini multi-file generation & targeted edit API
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

Create a `.env` file in the project root (or copy `.env.example` if present):

```env
GEMINI_API_KEY=your-gemini-api-key-here

# Optional overrides
# GEMINI_MODEL=gemini-3.5-flash-lite
# DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key-in-production
# DJANGO_DEBUG=True
# DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost
```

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
| `DJANGO_SECRET_KEY` | No | Local dev placeholder | Set a strong random value for production. |
| `DJANGO_DEBUG` | No | `True` | Enable/disable Django debug mode. |
| `DJANGO_ALLOWED_HOSTS` | No | `127.0.0.1,localhost` | Comma-separated allowed hosts. |

## API Endpoint

- **`POST /api/generate/`** (CSRF-protected)
  - Generates a new multi-page website (`mode: "generate"`), applies site-wide edits or adds pages (`mode: "edit"`), or performs surgical updates when `selected_element` is included (`element`, `lasso`, or `code` line selection).
  - Returns JSON with `files` (`[{ path, content }]`), `updated_files`, `active_file`, and `html`.

## Usage Tips

- **Switch or create projects:** Click the project header at the top of the left sidebar to expand the Projects accordion, search projects, jump straight to any page chip, or click **`+`** to start a fresh project.
- **Edit a specific area:** Enable **Pick** or **Lasso** in the preview toolbar, select the target, and describe your change in the floating bar or composer.
- **Edit specific code lines:** Open **Inspect & Code**, click a filename in the Explorer, and click or drag line numbers to highlight a range for AI editing — or toggle **Edit** to modify HTML directly and click **Save**.
- **Navigate generated pages:** In **Interact** mode, clicking relative links (like `about.html`) switches pages inside the preview automatically.

## Tech Stack

- **Backend:** Django, `google-genai`, `python-dotenv`
- **Frontend:** Vanilla JavaScript, Tailwind CSS (CDN), Inter & JetBrains Mono fonts
- **Storage:** Browser `localStorage` for projects & version history (no database required)
