/* Webloom Studio — Clean HTML, Standalone Offline CSS & ZIP Export */

/**
 * Strip any stray Webloom inspector markup/attributes so exported files are spotless.
 */
function stripWebloomArtifactsFromHtml(html) {
  let out = String(html || "");
  out = out.replace(/<style[^>]*id=["']webloom-inspector-style["'][^>]*>[\s\S]*?<\/style>\s*/gi, "");
  out = out.replace(/<script[^>]*id=["']webloom-inspector-script["'][^>]*>[\s\S]*?<\/script>\s*/gi, "");
  out = out.replace(/<span[^>]*data-wb-text-edit=["']true["'][^>]*>([\s\S]*?)<\/span>/gi, "$1");
  out = out.replace(/\s+data-wb-editing(?:=["'][^"']*["'])?/gi, "");
  out = out.replace(/\s+contenteditable=["']plaintext-only["']/gi, "");
  out = out.replace(/\s+data-webloom-ui=["']true["']/gi, "");
  return out;
}

/* ---- Pure-JS Offline Standalone CSS Extractor (no internet / CDN required) ---- */
const _TW_PALETTE = {
  white: "#ffffff",
  black: "#000000",
  transparent: "transparent",
  "slate-50": "#f8fafc", "slate-100": "#f1f5f9", "slate-200": "#e2e8f0", "slate-300": "#cbd5e1", "slate-400": "#94a3b8", "slate-500": "#64748b", "slate-600": "#475569", "slate-700": "#334155", "slate-800": "#1e293b", "slate-900": "#0f172a", "slate-950": "#020617",
  "gray-50": "#f9fafb", "gray-100": "#f3f4f6", "gray-200": "#e5e7eb", "gray-300": "#d1d5db", "gray-400": "#9ca3af", "gray-500": "#6b7280", "gray-600": "#4b5563", "gray-700": "#374151", "gray-800": "#1f2937", "gray-900": "#111827", "gray-950": "#030712",
  "zinc-50": "#fafafa", "zinc-100": "#f4f4f5", "zinc-200": "#e4e4e7", "zinc-300": "#d4d4d8", "zinc-400": "#a1a1aa", "zinc-500": "#71717a", "zinc-600": "#52525b", "zinc-700": "#3f3f46", "zinc-800": "#27272a", "zinc-900": "#18181b", "zinc-950": "#09090b",
  "neutral-50": "#fafafa", "neutral-100": "#f5f5f5", "neutral-200": "#e5e5e5", "neutral-300": "#d4d4d4", "neutral-400": "#a3a3a3", "neutral-500": "#737373", "neutral-600": "#525252", "neutral-700": "#404040", "neutral-800": "#262626", "neutral-900": "#171717",
  "stone-50": "#fafaf9", "stone-100": "#f5f5f4", "stone-200": "#e7e5e4", "stone-300": "#d6d3d1", "stone-400": "#a8a29e", "stone-500": "#78716c", "stone-600": "#57534e", "stone-700": "#44403c", "stone-800": "#292524", "stone-900": "#1c1917",
  "red-50": "#fef2f2", "red-500": "#ef4444", "red-600": "#dc2626", "red-700": "#b91c1c",
  "orange-50": "#fff7ed", "orange-500": "#f97316", "orange-600": "#ea580c", "orange-700": "#c2410c",
  "amber-50": "#fffbeb", "amber-100": "#fef3c7", "amber-200": "#fde68a", "amber-400": "#fbbf24", "amber-500": "#f59e0b", "amber-600": "#d97706", "amber-700": "#b45309", "amber-800": "#92400e", "amber-900": "#78350f",
  "yellow-400": "#facc15", "yellow-500": "#eab308",
  "emerald-50": "#ecfdf5", "emerald-100": "#d1fae5", "emerald-500": "#10b981", "emerald-600": "#059669", "emerald-700": "#047857", "emerald-800": "#065f46", "emerald-900": "#064e3b",
  "teal-50": "#f0fdfa", "teal-500": "#14b8a6", "teal-600": "#0d9488", "teal-700": "#0f766e",
  "cyan-500": "#06b6d4", "cyan-600": "#0891b2",
  "sky-500": "#0ea5e9", "sky-600": "#0284c7",
  "blue-50": "#eff6ff", "blue-500": "#3b82f6", "blue-600": "#2563eb", "blue-700": "#1d4ed8",
  "indigo-50": "#eef2ff", "indigo-100": "#e0e7ff", "indigo-500": "#6366f1", "indigo-600": "#4f46e5", "indigo-700": "#4338ca", "indigo-900": "#312e81",
  "violet-500": "#8b5cf6", "violet-600": "#7c3aed",
  "purple-500": "#a855f7", "purple-600": "#9333ea",
  "rose-50": "#fff1f2", "rose-100": "#ffe4e6", "rose-500": "#f43f5e", "rose-600": "#e11d48", "rose-700": "#be123c",
};

const _TW_SPACE = {
  "0": "0px", "px": "1px", "0.5": "0.125rem", "1": "0.25rem", "1.5": "0.375rem", "2": "0.5rem", "2.5": "0.625rem",
  "3": "0.75rem", "3.5": "0.875rem", "4": "1rem", "5": "1.25rem", "6": "1.5rem", "7": "1.75rem", "8": "2rem",
  "9": "2.25rem", "10": "2.5rem", "11": "2.75rem", "12": "3rem", "14": "3.5rem", "16": "4rem", "20": "5rem",
  "24": "6rem", "28": "7rem", "32": "8rem", "36": "9rem", "40": "10rem", "44": "11rem", "48": "12rem",
  "56": "14rem", "64": "16rem", "72": "18rem", "80": "20rem", "96": "24rem", "auto": "auto", "full": "100%",
  "1/2": "50%", "1/3": "33.333333%", "2/3": "66.666667%", "1/4": "25%", "3/4": "75%", "screen": "100vw",
};

const _TW_MAX_W = {
  xs: "20rem", sm: "24rem", md: "28rem", lg: "32rem", xl: "36rem", "2xl": "42rem",
  "3xl": "48rem", "4xl": "56rem", "5xl": "64rem", "6xl": "72rem", "7xl": "80rem",
  full: "100%", prose: "65ch", "screen-xl": "1280px",
};

const _TW_RADIUS = {
  none: "0px", sm: "0.125rem", "": "0.25rem", md: "0.375rem", lg: "0.5rem", xl: "0.75rem",
  "2xl": "1rem", "3xl": "1.5rem", full: "9999px",
};

const _TW_TEXT_SIZE = {
  xs: ["0.75rem", "1rem"], sm: ["0.875rem", "1.25rem"], base: ["1rem", "1.5rem"],
  lg: ["1.125rem", "1.75rem"], xl: ["1.25rem", "1.75rem"], "2xl": ["1.5rem", "2rem"],
  "3xl": ["1.875rem", "2.25rem"], "4xl": ["2.25rem", "2.5rem"], "5xl": ["3rem", "1.1"],
  "6xl": ["3.75rem", "1.05"], "7xl": ["4.5rem", "1"],
};

const _TW_FONT_WEIGHT = {
  thin: 100, extralight: 200, light: 300, normal: 400, medium: 500,
  semibold: 600, bold: 700, extrabold: 800, black: 900,
};

function _escapeCssClass(cls) {
  return String(cls).replace(/[^a-zA-Z0-9_-]/g, (ch) => "\\" + ch);
}

function _hexToRgba(hex, alphaPct) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${(alphaPct / 100).toFixed(2)})`;
}

function _resolveTwColor(token) {
  const slash = token.indexOf("/");
  const base = slash >= 0 ? token.slice(0, slash) : token;
  const alpha = slash >= 0 ? parseInt(token.slice(slash + 1), 10) : null;
  const hex = _TW_PALETTE[base];
  if (!hex) return null;
  if (alpha !== null && !Number.isNaN(alpha) && hex.startsWith("#")) return _hexToRgba(hex, alpha);
  return hex;
}

function _twUtilityToDecls(util) {
  const exact = {
    block: "display: block;", "inline-block": "display: inline-block;", inline: "display: inline;",
    flex: "display: flex;", "inline-flex": "display: inline-flex;", grid: "display: grid;",
    hidden: "display: none;", "flex-col": "flex-direction: column;", "flex-row": "flex-direction: row;",
    "flex-wrap": "flex-wrap: wrap;", "flex-1": "flex: 1 1 0%;", "shrink-0": "flex-shrink: 0;",
    "items-center": "align-items: center;", "items-start": "align-items: flex-start;", "items-end": "align-items: flex-end;", "items-stretch": "align-items: stretch;",
    "justify-center": "justify-content: center;", "justify-between": "justify-content: space-between;", "justify-start": "justify-content: flex-start;", "justify-end": "justify-content: flex-end;",
    relative: "position: relative;", absolute: "position: absolute;", fixed: "position: fixed;", sticky: "position: sticky;",
    "inset-0": "inset: 0;", "top-0": "top: 0;", "right-0": "right: 0;", "bottom-0": "bottom: 0;", "left-0": "left: 0;",
    "overflow-hidden": "overflow: hidden;", "overflow-x-hidden": "overflow-x: hidden;", "overflow-y-auto": "overflow-y: auto;",
    "text-left": "text-align: left;", "text-center": "text-align: center;", "text-right": "text-align: right;",
    "whitespace-nowrap": "white-space: nowrap;", "uppercase": "text-transform: uppercase;", "lowercase": "text-transform: lowercase;", "italic": "font-style: italic;",
    "underline": "text-decoration: underline;", "no-underline": "text-decoration: none;",
    "truncate": "overflow: hidden; text-overflow: ellipsis; white-space: nowrap;",
    "object-cover": "object-fit: cover;", "object-contain": "object-fit: contain;", "aspect-square": "aspect-ratio: 1 / 1;",
    "border": "border-width: 1px; border-style: solid;", "border-b": "border-bottom-width: 1px; border-bottom-style: solid;",
    "border-t": "border-top-width: 1px; border-top-style: solid;", "border-l": "border-left-width: 1px; border-left-style: solid;", "border-r": "border-right-width: 1px; border-right-style: solid;",
    "shadow-sm": "box-shadow: 0 1px 2px rgba(0,0,0,0.06);",
    "shadow": "box-shadow: 0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06);",
    "shadow-md": "box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.06);",
    "shadow-lg": "box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.05);",
    "shadow-xl": "box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.05);",
    "shadow-2xl": "box-shadow: 0 25px 50px -12px rgba(0,0,0,0.22);",
    "min-h-screen": "min-height: 100vh;", "h-screen": "height: 100vh;", "w-screen": "width: 100vw;",
    "mx-auto": "margin-left: auto; margin-right: auto;",
    "transition": "transition: all 0.18s ease;", "transition-all": "transition: all 0.18s ease;", "transition-colors": "transition: color 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;",
    "cursor-pointer": "cursor: pointer;", "antialiased": "-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;",
    "leading-none": "line-height: 1;", "leading-tight": "line-height: 1.25;", "leading-snug": "line-height: 1.375;", "leading-normal": "line-height: 1.5;", "leading-relaxed": "line-height: 1.625;",
    "tracking-tight": "letter-spacing: -0.025em;", "tracking-wide": "letter-spacing: 0.025em;", "tracking-wider": "letter-spacing: 0.05em;", "tracking-widest": "letter-spacing: 0.1em;",
    "backdrop-blur": "backdrop-filter: blur(8px);", "backdrop-blur-md": "backdrop-filter: blur(12px);", "backdrop-blur-sm": "backdrop-filter: blur(4px);",
  };
  if (exact[util]) return exact[util];

  let m;
  if ((m = util.match(/^z-(\d+)$/))) return `z-index: ${m[1]};`;
  if ((m = util.match(/^opacity-(\d+)$/))) return `opacity: ${(parseInt(m[1], 10) / 100).toFixed(2)};`;
  if ((m = util.match(/^grid-cols-(\d+)$/))) return `grid-template-columns: repeat(${m[1]}, minmax(0, 1fr));`;
  if ((m = util.match(/^col-span-(\d+)$/))) return `grid-column: span ${m[1]} / span ${m[1]};`;
  if ((m = util.match(/^gap-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `gap: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^gap-x-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `column-gap: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^gap-y-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `row-gap: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^p-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^px-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-left: ${_TW_SPACE[m[1]]}; padding-right: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^py-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-top: ${_TW_SPACE[m[1]]}; padding-bottom: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^pt-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-top: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^pb-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-bottom: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^pl-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-left: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^pr-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `padding-right: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^m-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^mx-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-left: ${_TW_SPACE[m[1]]}; margin-right: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^my-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-top: ${_TW_SPACE[m[1]]}; margin-bottom: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^mt-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-top: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^mb-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-bottom: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^ml-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-left: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^mr-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `margin-right: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^w-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `width: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^h-([a-z0-9./]+)$/)) && _TW_SPACE[m[1]]) return `height: ${_TW_SPACE[m[1]]};`;
  if ((m = util.match(/^max-w-([a-z0-9-]+)$/)) && _TW_MAX_W[m[1]]) return `max-width: ${_TW_MAX_W[m[1]]};`;
  if ((m = util.match(/^rounded(?:-([a-z0-9]+))?$/)) && (m[1] || "") in _TW_RADIUS) return `border-radius: ${_TW_RADIUS[m[1] || ""]};`;
  if ((m = util.match(/^font-([a-z]+)$/)) && _TW_FONT_WEIGHT[m[1]]) return `font-weight: ${_TW_FONT_WEIGHT[m[1]]};`;
  if ((m = util.match(/^text-([a-z0-9]+)$/)) && _TW_TEXT_SIZE[m[1]]) {
    const [fs, lh] = _TW_TEXT_SIZE[m[1]];
    return `font-size: ${fs}; line-height: ${lh};`;
  }
  if ((m = util.match(/^text-\[(clamp\([^\]]+\)|[0-9.]+(?:px|rem|em|vw))\]$/))) return `font-size: ${m[1].replace(/_/g, " ")};`;
  if ((m = util.match(/^leading-\[([0-9.]+(?:px|rem|em)?)\]$/))) return `line-height: ${m[1]};`;
  if ((m = util.match(/^bg-([a-z0-9-/]+)$/))) {
    const c = _resolveTwColor(m[1]);
    if (c) return `background-color: ${c};`;
  }
  if ((m = util.match(/^text-([a-z0-9-/]+)$/))) {
    const c = _resolveTwColor(m[1]);
    if (c) return `color: ${c};`;
  }
  if ((m = util.match(/^border-([a-z0-9-/]+)$/))) {
    const c = _resolveTwColor(m[1]);
    if (c) return `border-color: ${c};`;
  }
  if ((m = util.match(/^bg-\[(#[0-9a-fA-F]{3,8})\]$/))) return `background-color: ${m[1]};`;
  if ((m = util.match(/^text-\[(#[0-9a-fA-F]{3,8})\]$/))) return `color: ${m[1]};`;
  if ((m = util.match(/^border-\[(#[0-9a-fA-F]{3,8})\]$/))) return `border-color: ${m[1]};`;
  return null;
}

/**
 * Extract inline <style> blocks and compile used utility classes into a standalone
 * offline stylesheet that works without the Tailwind CDN or an internet connection.
 */
function extractStandaloneCss(filesObj) {
  const inlineBlocks = [];
  const seenBlocks = new Set();
  const classSet = new Set();

  sortedFileKeys(filesObj).forEach((fname) => {
    const clean = stripWebloomArtifactsFromHtml(filesObj[fname] || "");
    const styleRe = /<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/gi;
    let sm;
    while ((sm = styleRe.exec(clean))) {
      const css = sm[1].trim();
      if (css && !seenBlocks.has(css)) {
        seenBlocks.add(css);
        inlineBlocks.push(css);
      }
    }
    const classRe = /class\s*=\s*["']([^"']+)["']/gi;
    let cm;
    while ((cm = classRe.exec(clean))) {
      cm[1].split(/\s+/).forEach((tok) => { if (tok) classSet.add(tok); });
    }
  });

  const baseRules = [];
  const hoverRules = [];
  const spaceYRules = [];
  const mediaBuckets = { sm: [], md: [], lg: [], xl: [] };
  const breakpoints = { sm: "640px", md: "768px", lg: "1024px", xl: "1280px" };

  classSet.forEach((rawCls) => {
    let cls = rawCls;
    let bp = null;
    let isHover = false;

    const parts = cls.split(":");
    const util = parts.pop();
    parts.forEach((mod) => {
      if (breakpoints[mod]) bp = mod;
      else if (mod === "hover") isHover = true;
    });

    const esc = _escapeCssClass(rawCls);
    let sy;
    if ((sy = util.match(/^space-y-([a-z0-9./]+)$/)) && _TW_SPACE[sy[1]]) {
      const rule = `.${esc} > :not([hidden]) ~ :not([hidden]) { margin-top: ${_TW_SPACE[sy[1]]}; }`;
      if (bp) mediaBuckets[bp].push(rule);
      else spaceYRules.push(rule);
      return;
    }

    const decls = _twUtilityToDecls(util);
    if (!decls) return;
    const selector = isHover ? `.${esc}:hover` : `.${esc}`;
    const rule = `${selector} { ${decls} }`;
    if (bp) mediaBuckets[bp].push(rule);
    else if (isHover) hoverRules.push(rule);
    else baseRules.push(rule);
  });

  const sections = [
    `/* Webloom Standalone Offline Stylesheet — no internet connection required */`,
    `*, *::before, *::after { box-sizing: border-box; }\nhtml { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }\nbody { margin: 0; overflow-x: hidden; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.5; color: #0f172a; background: #ffffff; }\nimg, svg, video { display: block; max-width: 100%; }\nbutton, input, textarea, select { font: inherit; color: inherit; }\na { color: inherit; }\nh1, h2, h3, h4, h5, h6, p { margin: 0; }\nul, ol { margin: 0; padding: 0; list-style: none; }`,
  ];

  if (baseRules.length) sections.push(`/* Utility Classes */\n${baseRules.join("\n")}`);
  if (spaceYRules.length) sections.push(`/* Vertical Spacing */\n${spaceYRules.join("\n")}`);
  if (hoverRules.length) sections.push(`/* Hover States */\n${hoverRules.join("\n")}`);

  ["sm", "md", "lg", "xl"].forEach((bp) => {
    if (mediaBuckets[bp].length) {
      sections.push(`@media (min-width: ${breakpoints[bp]}) {\n  ${mediaBuckets[bp].join("\n  ")}\n}`);
    }
  });

  if (inlineBlocks.length) sections.push(`/* Page Custom Styles */\n${inlineBlocks.join("\n\n")}`);

  return sections.join("\n\n") + "\n";
}

/**
 * Produce clean HTML files linked to a standalone local CSS file (offline-ready).
 * Preserves scripts, internal relative navigation links, and local assets/ paths.
 */
function buildStandaloneExportFiles(filesObj, cssFilename = "styles.css") {
  const css = extractStandaloneCss(filesObj);
  const outFiles = {};

  sortedFileKeys(filesObj).forEach((fname) => {
    let html = stripWebloomArtifactsFromHtml(filesObj[fname] || "");
    // Remove external Tailwind CDN & Google Fonts links so the site works offline
    html = html.replace(/<script[^>]*src=["']https?:\/\/cdn\.tailwindcss\.com[^"']*["'][^>]*><\/script>\s*/gi, "");
    html = html.replace(/<link[^>]*href=["']https?:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*["'][^>]*>\s*/gi, "");
    // Remove inline <style> blocks since they have been consolidated into styles.css
    html = html.replace(/<style(?:\s[^>]*)?>[\s\S]*?<\/style>\s*/gi, "");

    const linkTag = `  <link rel="stylesheet" href="${cssFilename}" />\n`;
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${linkTag}</head>`);
    } else {
      html = linkTag + html;
    }
    outFiles[fname] = html;
  });

  return { files: outFiles, css };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ========= Pure-JS Zero-Dependency ZIP Exporter (HTML + CSS + binary assets) ========= */
function buildZipBlob(filesObj, binaryAssets) {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;

  function addEntry(name, dataBytes) {
    const nameBytes = enc.encode(name);
    const crc = crc32(dataBytes);

    const lh = new DataView(new ArrayBuffer(30 + nameBytes.length));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, dataBytes.length, true);
    lh.setUint32(22, dataBytes.length, true);
    lh.setUint16(26, nameBytes.length, true);
    new Uint8Array(lh.buffer).set(nameBytes, 30);

    const ch = new DataView(new ArrayBuffer(46 + nameBytes.length));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, dataBytes.length, true);
    ch.setUint32(24, dataBytes.length, true);
    ch.setUint16(28, nameBytes.length, true);
    ch.setUint32(42, offset, true);
    new Uint8Array(ch.buffer).set(nameBytes, 46);

    locals.push(new Uint8Array(lh.buffer), dataBytes);
    centrals.push(new Uint8Array(ch.buffer));
    offset += lh.byteLength + dataBytes.length;
  }

  sortedFileKeys(filesObj).forEach((name) => {
    const content = name.toLowerCase().endsWith(".html")
      ? stripWebloomArtifactsFromHtml(filesObj[name] || "")
      : (filesObj[name] || "");
    addEntry(name, enc.encode(content));
  });
  (binaryAssets || []).forEach((asset) => {
    if (asset && asset.path && asset.bytes) addEntry(asset.path, asset.bytes);
  });

  const centralSize = centrals.reduce((sum, arr) => sum + arr.length, 0);
  const count = centrals.length;
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, count, true);
  eocd.setUint16(10, count, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);

  return new Blob([...locals, ...centrals, new Uint8Array(eocd.buffer)], { type: "application/zip" });
}
