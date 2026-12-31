/* Webloom Studio — Configuration, Themes, Device Presets & Pure Helpers */

/* ========= Constants ========= */
const THEMES = [
  { id: "light", label: "Light", desc: "Clean studio white", swatch: ["#ffffff", "#4f46e5"] },
  { id: "dark", label: "Obsidian", desc: "Sleek dark workspace", swatch: ["#11141c", "#6366f1"] },
  { id: "midnight", label: "Midnight", desc: "Deep navy & sky", swatch: ["#0c1424", "#0ea5e9"] },
  { id: "warm", label: "Paper", desc: "Warm editorial tone", swatch: ["#fcfaf6", "#c25e36"] },
  { id: "emerald", label: "Sage", desc: "Calm botanical tint", swatch: ["#fbfdfc", "#0d9488"] },
];

const THEME_ACCENTS = {
  light: "#4f46e5",
  dark: "#818cf8",
  midnight: "#38bdf8",
  warm: "#c25e36",
  emerald: "#0d9488",
};

const DEVICE_GROUPS = [
  {
    label: "Desktop & Laptop",
    items: [
      { id: "fluid", name: "Fluid Full Width", cat: "fluid", width: null, height: null, kind: "fluid" },
      { id: "ultrawide", name: "Ultrawide", cat: "desktop", width: 1920, height: 1080, kind: "desktop" },
      { id: "desktop-hd", name: "Desktop HD", cat: "desktop", width: 1440, height: 900, kind: "desktop" },
      { id: "desktop-std", name: "Desktop", cat: "desktop", width: 1366, height: 768, kind: "desktop" },
      { id: "laptop", name: "Laptop", cat: "laptop", width: 1280, height: 720, kind: "laptop" },
      { id: "laptop-sm", name: "Small Laptop", cat: "laptop", width: 1024, height: 768, kind: "laptop" },
    ],
  },
  {
    label: "Tablets",
    items: [
      { id: "ipad-pro", name: 'iPad Pro 12.9"', cat: "tablet", width: 1024, height: 1366, kind: "tablet" },
      { id: "surface-pro", name: "Surface Pro", cat: "tablet", width: 912, height: 1368, kind: "tablet" },
      { id: "ipad-air", name: "iPad Air", cat: "tablet", width: 820, height: 1180, kind: "tablet" },
      { id: "ipad-mini", name: "iPad Mini", cat: "tablet", width: 768, height: 1024, kind: "tablet" },
    ],
  },
  {
    label: "Phones",
    items: [
      { id: "iphone-16-pm", name: "iPhone 16 Pro Max", cat: "mobile", width: 430, height: 932, kind: "phone" },
      { id: "pixel-8-pro", name: "Pixel 8 Pro", cat: "mobile", width: 412, height: 915, kind: "phone" },
      { id: "iphone-15-pro", name: "iPhone 15 / 16 Pro", cat: "mobile", width: 393, height: 852, kind: "phone" },
      { id: "iphone-14", name: "iPhone 14", cat: "mobile", width: 390, height: 844, kind: "phone" },
      { id: "iphone-se", name: "iPhone SE", cat: "mobile", width: 375, height: 667, kind: "phone" },
      { id: "galaxy-s24", name: "Galaxy S24", cat: "mobile", width: 360, height: 780, kind: "phone" },
      { id: "compact-mobile", name: "Compact Mobile", cat: "mobile", width: 320, height: 568, kind: "phone" },
    ],
  },
];

const ALL_DEVICES = DEVICE_GROUPS.flatMap((g) => g.items);
const CATEGORY_DEFAULTS = { fluid: "fluid", desktop: "desktop-hd", laptop: "laptop", tablet: "ipad-air", mobile: "iphone-15-pro" };

const PRESETS = {
  portfolio: "Create a clean editorial single-page portfolio website for Maya Lin, an independent product designer. Include anchor-linked sections for Intro (#hero), Selected Work (#work), About & Capabilities (#about), and Contact (#contact).",
  cafe: "Create a cozy, modern single-page website for Kova Coffee, a specialty neighborhood café and roastery. Include anchor-linked sections for Hero (#hero), Drinks & Pastries (#menu), Our Story (#about), and Visit & Contact (#contact) using placeholders for prices and hours.",
  restaurant: "Create an elevated single-page website for Saffron Table, a contemporary dining restaurant. Include anchor-linked sections for Hero (#hero), Featured Dishes (#menu), Our Kitchen (#about), Private Dining (#events), and Reservations & Contact (#contact) using placeholders for prices, ratings, and hours.",
  saas: "Create a modern single-page SaaS landing page for Northstar, a fast project workspace for product teams. Include anchor-linked sections for Hero (#hero), Features (#features), Pricing Tiers (#pricing), FAQ (#faq), and Get Started (#contact) using placeholders for pricing.",
  ecommerce: "Create a crisp, minimal single-page e-commerce storefront for Loom & Clay, a handmade homeware brand. Include anchor-linked sections for Hero (#hero), Featured Products (#shop) with category filters and cart drawer UI, Brand Story (#about), and Newsletter & Support (#contact) using placeholders for prices and reviews.",
  bakery: "Create a warm, inviting single-page website for Malabar Crust, an artisan sourdough bakery and spice pastry shop in Kochi. Include anchor-linked sections for Hero (#hero), Signature Menu (#menu), Our Story (#about), and Visit & Contact (#contact) with a newsletter signup and mobile-friendly navbar.",
  multipage_cafe: "Create a warm multi-page website for Kova Roasters, an artisan specialty coffee café and bakery. Build 4 separate linked pages: index.html (home), menu.html (coffee & pastry menu), story.html (our roasting story & team), and contact.html (location & contact form) using placeholders for prices and hours.",
};
PRESETS.product = PRESETS.saas;

const PROJECTS_KEY = "webloom_projects_v1";
const ACTIVE_PROJECT_KEY = "webloom_active_project_v1";
const LEGACY_HISTORY_KEY = "webloom_django_session_history_v1";
const THEME_KEY = "webloom_theme_v1";
const TIP_SEEN_KEY = "webloom_editing_tip_seen_v1";
const DB_NAME = "webloom_studio_db";
const DB_VERSION = 1;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB upload limit
const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const REQUEST_TIMEOUT_MS = 95000; // 95s client-side timeout


/* ========= Helpers ========= */
function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeFilename(name, fallback = "page.html") {
  let raw = String(name || "").trim().replace(/\\/g, "/").split("/").pop().trim();
  raw = raw.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^[.-]+|[.-]+$/g, "").toLowerCase();
  if (!raw) return fallback;
  if (!/\.(html|htm)$/i.test(raw)) {
    raw = raw.replace(/\.[^.]*$/, "") + ".html";
  }
  return raw.replace(/\.htm$/i, ".html").slice(0, 64);
}

function sortedFileKeys(filesObj) {
  return Object.keys(filesObj || {}).sort((a, b) => {
    if (a === "index.html") return -1;
    if (b === "index.html") return 1;
    return a.localeCompare(b);
  });
}

function deriveProjectName(promptText) {
  const cleaned = String(promptText || "")
    .replace(/^(please\s+)?(create|build|make|design|generate|add|change|instead of)\s+(a|an|the|another|single|new)?\s*/i, "")
    .replace(/\b(multi-page|single-page|responsive|modern|clean|warm|website|landing page|web page|page for|site)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[,.\s-]+|[,.\s-]+$/g, "")
    .trim();
  if (!cleaned) return "Untitled Project";
  const words = cleaned.split(" ").slice(0, 4).join(" ");
  return words.length > 32 ? words.slice(0, 32).trim() + "…" : words.charAt(0).toUpperCase() + words.slice(1);
}

function ensureViewportMeta(html) {
  const input = String(html || "");
  if (!input.trim()) return input;
  // Do not duplicate an existing viewport meta tag
  if (/<meta\b[^>]*\bname\s*=\s*["']viewport["'][^>]*>/i.test(input)) {
    return input;
  }
  const viewportTag = '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />\n';
  if (/<head\b[^>]*>/i.test(input)) {
    return input.replace(/<head\b[^>]*>/i, (match) => `${match}\n${viewportTag}`);
  }
  if (/<html\b[^>]*>/i.test(input)) {
    return input.replace(/<html\b[^>]*>/i, (match) => `${match}\n<head>\n${viewportTag}</head>`);
  }
  return `<head>\n${viewportTag}</head>\n${input}`;
}

function getActiveProject() {
  return projects.find((p) => p.id === activeProjectId) || null;
}

function getActiveHtml() {
  const p = getActiveProject();
  if (!p || !p.files) return "";
  return p.files[p.activeFile] || p.files["index.html"] || "";
}

function relativeTime(iso) {
  try {
    const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function formatTime(iso) {
  try { return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}

function blankPageHtml(filename) {
  const title = filename.replace(/\.html$/i, "").replace(/[-_]/g, " ");
  const pretty = title.charAt(0).toUpperCase() + title.slice(1);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${pretty}</title>
  <script src="https://cdn.tailwindcss.com"><\/script>
</head>
<body class="min-h-screen bg-slate-50 text-slate-900">
  <header class="border-b border-slate-200 bg-white px-6 py-4">
    <div class="mx-auto flex max-w-6xl items-center justify-between">
<a href="index.html" class="font-semibold">Back Home</a>
<span class="text-sm text-slate-500">${pretty}</span>
    </div>
  </header>
  <main class="mx-auto max-w-4xl px-6 py-20 text-center">
    <h1 class="text-4xl font-bold tracking-tight">${pretty}</h1>
    <p class="mt-4 text-slate-600">Ask Webloom in the chat to design this page matching the rest of your website.</p>
  </main>
</body>
</html>`;
}

