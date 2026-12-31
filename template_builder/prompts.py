"""System instructions and prompt builders for Webloom AI Web Studio."""
import re

from .validation import DATA_URI_IMAGE_RE, order_files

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


def build_attached_assets_block(raw_attached) -> str:
    """Build metadata-only asset instructions (never includes image bytes or base64)."""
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

    if not attached_lines:
        return ""

    return (
        "\n\nUSER-UPLOADED LOCAL ASSETS (use these EXACT relative src paths in the HTML — do NOT alter or replace them with Unsplash URLs):\n"
        + "\n".join(attached_lines)
        + "\n- For role=logo: place it in the navbar/header (and footer if appropriate) as a crisp circular/square fixed-size logo (`h-9 w-9 shrink-0 rounded-full object-cover aspect-square`)."
        + "\n- For role=photo: place each photo naturally in the hero, menu, gallery, about, or matching section requested by the user using `object-cover`."
    )


def build_generation_request(mode: str, prompt: str, ai_files: dict, active_file: str, selected_element, attached_block: str) -> tuple:
    """Return (system_instruction, user_content, temperature) for the requested mode."""
    if mode == "edit":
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

            user_content = (
                f"ACTIVE FILE: {active_file}\n\n"
                f"CURRENT FILE HTML:\n{active_html}\n\n"
                f"SELECTED TARGET (edit ONLY this part in {active_file}):\n{target_block}\n\n"
                f"EDIT REQUEST:\n{prompt}{attached_block}\n\n"
                f"Return ONLY the complete updated {active_file} wrapped in "
                f"===FILE: {active_file}=== ... ===END_FILE===."
            )
            return TARGETED_EDIT_SYSTEM_INSTRUCTION, user_content, 0.25

        file_list_str = ", ".join(sorted(ai_files.keys()))
        project_dump = "\n\n".join(
            f"===FILE: {item['path']}===\n{item['content']}\n===END_FILE==="
            for item in order_files(ai_files)
        )
        user_content = (
            f"PROJECT FILE LIST: {file_list_str}\n"
            f"ACTIVE FILE: {active_file}\n\n"
            f"PROJECT FILES:\n{project_dump}\n\n"
            f"EDIT REQUEST:\n{prompt}{attached_block}\n\n"
            "Return ONLY the created or modified files wrapped in "
            "===FILE: filename.html=== ... ===END_FILE===."
        )
        return EDIT_SYSTEM_INSTRUCTION, user_content, 0.35

    user_content = (
        f"WEBSITE PROMPT:\n{prompt}{attached_block}\n\n"
        "Generate a single complete responsive index.html with anchor-linked sections by default "
        "(only create multiple .html files if the user explicitly asks for multiple/separate pages). "
        "Include ===PROJECT_NAME: Brand Name=== before ===FILE: index.html=== ... ===END_FILE===."
    )
    return GENERATE_SYSTEM_INSTRUCTION, user_content, 0.72
