/* Webloom Studio — Sandboxed Iframe Inspector & postMessage Bridge */

const ALLOWED_INSPECTOR_MSG_TYPES = new Set([
  "ready",
  "viewport-info",
  "text-edited",
  "replace-image-click",
  "navigate",
  "selected",
  "cleared",
  "escape",
]);

function isValidHexColor(value) {
  return typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value.trim());
}

function isSafeRelativePageHref(href) {
  if (typeof href !== "string") return false;
  const clean = href.trim();
  if (!clean || clean.length > 120) return false;
  if (/^(https?:|mailto:|tel:|javascript:|data:|vbscript:|\/\/)/i.test(clean)) return false;
  if (clean.includes("..") || clean.includes("\\") || clean.startsWith("#")) return false;
  return /^[a-zA-Z0-9._-]+\.(?:html|htm)$/i.test(clean.replace(/^\.\//, "").split("#")[0].split("?")[0]);
}

/**
 * Strictly validate incoming postMessage events from the sandboxed preview iframe.
 * Checks event.source, allowed opaque/same origin, envelope tag, message type, and payload shape.
 */
function isValidInspectorMessage(event, iframeEl) {
  if (!event || !iframeEl || !iframeEl.contentWindow) return false;
  if (event.source !== iframeEl.contentWindow) return false;
  const allowedOrigin = event.origin === "null" || event.origin === "" || (typeof window !== "undefined" && event.origin === window.location.origin);
  if (!allowedOrigin) return false;

  const msg = event.data;
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return false;
  if (msg.source !== "webloom-inspector") return false;
  if (!ALLOWED_INSPECTOR_MSG_TYPES.has(msg.type)) return false;

  switch (msg.type) {
    case "ready":
    case "cleared":
    case "escape":
      return true;
    case "viewport-info":
      return (
        typeof msg.innerWidth === "number" && Number.isFinite(msg.innerWidth) && msg.innerWidth >= 100 && msg.innerWidth <= 10000 &&
        typeof msg.innerHeight === "number" && Number.isFinite(msg.innerHeight) && msg.innerHeight >= 100 && msg.innerHeight <= 10000
      );
    case "navigate":
      return isSafeRelativePageHref(msg.href);
    case "replace-image-click":
      return Boolean(
        msg.payload && typeof msg.payload === "object" &&
        Number.isInteger(msg.payload.img_index) && msg.payload.img_index >= 0
      );
    case "text-edited":
      return Boolean(
        msg.payload && typeof msg.payload === "object" &&
        typeof msg.payload.tag === "string" && /^[a-z0-9]{1,20}$/i.test(msg.payload.tag) &&
        typeof msg.payload.original_text === "string" &&
        typeof msg.payload.new_text === "string" &&
        (msg.payload.node_edits === undefined || Array.isArray(msg.payload.node_edits))
      );
    case "selected":
      return Boolean(
        msg.payload && typeof msg.payload === "object" &&
        typeof msg.payload.tag === "string" && msg.payload.tag.length <= 40 &&
        typeof msg.payload.selector === "string" && msg.payload.selector.length <= 400
      );
    default:
      return false;
  }
}

/* ========= Samsung-AI-Style Freehand Lasso + Relative Multi-Page Link Nav ========= */
function buildInspectorSnippet(accent) {
  const safeHex = isValidHexColor(accent) ? accent.trim() : "#4f46e5";
  const safeAccent = JSON.stringify(safeHex);
  accent = safeHex;
  return `
<style id="webloom-inspector-style" data-webloom-ui="true">
  [data-webloom-ui="true"] { box-sizing: border-box !important; }
  .wb-overlay-root { position: absolute; inset: 0; pointer-events: none; z-index: 2147483640; overflow: visible; }
  .wb-box { position: absolute; pointer-events: none; border-radius: 8px; transition: all 0.08s ease-out; }
  .wb-box-hover { border: 2px dashed var(--wb-accent, ${accent}); background: rgba(99, 102, 241, 0.07); }
  .wb-box-locked { border: 2px solid var(--wb-accent, ${accent}); background: rgba(99, 102, 241, 0.045); box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.14); }
  .wb-box-lasso-match { border: 1.5px solid var(--wb-accent, ${accent}); background: rgba(99, 102, 241, 0.03); box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.10); }
  .wb-corner { position: absolute; width: 9px; height: 9px; border-radius: 999px; background: #fff; border: 2px solid var(--wb-accent, ${accent}); }
  .wb-tag {
    position: absolute; padding: 3px 9px; border-radius: 999px;
    background: linear-gradient(135deg, var(--wb-accent, ${accent}), #06b6d4);
    color: #fff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600;
    white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,0.22);
  }
  .wb-lasso-svg { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  @keyframes wbLassoFlow { 0% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: -48; } }
  .wb-lasso-stroke-live { fill: url(#wbLassoFill); stroke: url(#wbLassoGrad); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; filter: url(#wbLassoGlow); }
  .wb-lasso-stroke-locked { fill: url(#wbLassoFill); stroke: url(#wbLassoGrad); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 14 10; filter: url(#wbLassoGlow); animation: wbLassoFlow 1.8s linear infinite; }
  .wb-shield { position: fixed; inset: 0; z-index: 2147483642; cursor: crosshair; background: transparent; display: none; touch-action: none; }
  .wb-img-replace-btn {
    position: absolute; z-index: 2147483644; display: none; align-items: center; gap: 5px;
    padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.28);
    background: rgba(15, 23, 42, 0.88); color: #fff; cursor: pointer; pointer-events: auto;
    font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; font-size: 11px; font-weight: 600;
    box-shadow: 0 8px 22px rgba(0,0,0,0.34); backdrop-filter: blur(8px); white-space: nowrap;
    transition: transform 0.12s ease, background-color 0.12s ease;
  }
  .wb-img-replace-btn:hover { background: var(--wb-accent, ${accent}); transform: scale(1.04); }
  .wb-img-outline {
    position: absolute; pointer-events: none; border: 2px solid var(--wb-accent, ${accent});
    border-radius: 8px; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.18); display: none; z-index: 2147483641;
  }
</style>
<script id="webloom-inspector-script" data-webloom-ui="true">
(function () {
  var accent = ${safeAccent};
  var mode = "off";
  var lockedEl = null, lockedMode = null, isDrawing = false, rawPoints = [], lockedPoints = null;

  var docRoot = document.createElement("div");
  docRoot.className = "wb-overlay-root";
  docRoot.setAttribute("data-webloom-ui", "true");
  docRoot.style.setProperty("--wb-accent", accent);

  var hoverBox = document.createElement("div");
  hoverBox.className = "wb-box wb-box-hover"; hoverBox.style.display = "none"; hoverBox.setAttribute("data-webloom-ui", "true");

  var lockedBox = document.createElement("div");
  lockedBox.className = "wb-box wb-box-locked"; lockedBox.style.display = "none"; lockedBox.setAttribute("data-webloom-ui", "true");
  ["tl", "tr", "bl", "br"].forEach(function (pos) {
    var dot = document.createElement("span");
    dot.className = "wb-corner";
    dot.style[pos[0] === "t" ? "top" : "bottom"] = "-5px";
    dot.style[pos[1] === "l" ? "left" : "right"] = "-5px";
    dot.setAttribute("data-webloom-ui", "true");
    lockedBox.appendChild(dot);
  });

  var tagEl = document.createElement("div");
  tagEl.className = "wb-tag"; tagEl.style.display = "none"; tagEl.setAttribute("data-webloom-ui", "true");

  var svgNS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "wb-lasso-svg"); svg.setAttribute("data-webloom-ui", "true");
  var defs = document.createElementNS(svgNS, "defs");

  var grad = document.createElementNS(svgNS, "linearGradient");
  grad.setAttribute("id", "wbLassoGrad"); grad.setAttribute("x1", "0%"); grad.setAttribute("y1", "0%"); grad.setAttribute("x2", "100%"); grad.setAttribute("y2", "100%");
  [["0%","#6366f1"],["35%","#06b6d4"],["70%","#a855f7"],["100%","#ec4899"]].forEach(function (s) {
    var st = document.createElementNS(svgNS, "stop"); st.setAttribute("offset", s[0]); st.setAttribute("stop-color", s[1]); grad.appendChild(st);
  });
  var fillGrad = document.createElementNS(svgNS, "linearGradient");
  fillGrad.setAttribute("id", "wbLassoFill"); fillGrad.setAttribute("x1", "0%"); fillGrad.setAttribute("y1", "0%"); fillGrad.setAttribute("x2", "100%"); fillGrad.setAttribute("y2", "100%");
  [["0%","rgba(99,102,241,0.12)"],["50%","rgba(6,182,212,0.10)"],["100%","rgba(168,85,247,0.12)"]].forEach(function (s) {
    var st = document.createElementNS(svgNS, "stop"); st.setAttribute("offset", s[0]); st.setAttribute("stop-color", s[1]); fillGrad.appendChild(st);
  });
  var glow = document.createElementNS(svgNS, "filter");
  glow.setAttribute("id", "wbLassoGlow"); glow.setAttribute("x", "-30%"); glow.setAttribute("y", "-30%"); glow.setAttribute("width", "160%"); glow.setAttribute("height", "160%");
  var blur = document.createElementNS(svgNS, "feGaussianBlur"); blur.setAttribute("stdDeviation", "3"); blur.setAttribute("result", "coloredBlur");
  var merge = document.createElementNS(svgNS, "feMerge");
  var mn1 = document.createElementNS(svgNS, "feMergeNode"); mn1.setAttribute("in", "coloredBlur");
  var mn2 = document.createElementNS(svgNS, "feMergeNode"); mn2.setAttribute("in", "SourceGraphic");
  merge.appendChild(mn1); merge.appendChild(mn2); glow.appendChild(blur); glow.appendChild(merge);
  defs.appendChild(grad); defs.appendChild(fillGrad); defs.appendChild(glow); svg.appendChild(defs);

  var lassoPath = document.createElementNS(svgNS, "path");
  lassoPath.setAttribute("class", "wb-lasso-stroke-live"); lassoPath.setAttribute("fill", "none"); lassoPath.style.display = "none";
  svg.appendChild(lassoPath);

  var shield = document.createElement("div");
  shield.className = "wb-shield"; shield.setAttribute("data-webloom-ui", "true");

  var imgOutline = document.createElement("div");
  imgOutline.className = "wb-img-outline"; imgOutline.setAttribute("data-webloom-ui", "true");

  var imgReplaceBtn = document.createElement("button");
  imgReplaceBtn.type = "button";
  imgReplaceBtn.className = "wb-img-replace-btn";
  imgReplaceBtn.setAttribute("data-webloom-ui", "true");
  imgReplaceBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path></svg><span>Replace image</span>';
  var hoveredImgEl = null;
  var hideImgBtnTimer = null;

  function getImgIndex(imgEl) {
    var imgs = Array.prototype.slice.call(document.querySelectorAll("img")).filter(function (n) { return !isUiNode(n); });
    return imgs.indexOf(imgEl);
  }
  function isLogoImg(imgEl) {
    var hint = ((imgEl.getAttribute("alt") || "") + " " + (imgEl.className || "") + " " + (imgEl.getAttribute("src") || "")).toLowerCase();
    return /logo|brand|icon|avatar/.test(hint) || Boolean(imgEl.closest && imgEl.closest("header, nav"));
  }
  function showReplaceForImg(imgEl) {
    if (!imgEl || isUiNode(imgEl) || mode === "lasso" || mode === "element") { hideReplaceForImg(); return; }
    if (hideImgBtnTimer) { clearTimeout(hideImgBtnTimer); hideImgBtnTimer = null; }
    hoveredImgEl = imgEl;
    var b = getDocBounds(imgEl);
    if (b.width < 18 || b.height < 18) { hideReplaceForImg(); return; }
    imgOutline.style.display = "block";
    imgOutline.style.left = Math.max(0, b.left - 2) + "px";
    imgOutline.style.top = Math.max(0, b.top - 2) + "px";
    imgOutline.style.width = (b.width + 4) + "px";
    imgOutline.style.height = (b.height + 4) + "px";
    var btnLabel = imgReplaceBtn.querySelector("span");
    if (btnLabel) btnLabel.textContent = isLogoImg(imgEl) ? "Replace logo" : "Replace image";
    imgReplaceBtn.style.display = "inline-flex";
    var btnLeft = b.width > 130 ? (b.left + 8) : Math.max(4, Math.min(b.left, document.documentElement.scrollWidth - 130));
    var btnTop = b.height > 56 ? (b.top + 8) : Math.max(4, b.top + b.height + 6);
    imgReplaceBtn.style.left = btnLeft + "px";
    imgReplaceBtn.style.top = btnTop + "px";
  }
  function hideReplaceForImg() {
    hoveredImgEl = null;
    imgOutline.style.display = "none";
    imgReplaceBtn.style.display = "none";
  }
  function triggerReplaceImg(imgEl) {
    var idx = getImgIndex(imgEl);
    if (idx < 0) return;
    window.parent.postMessage({
source: "webloom-inspector",
type: "replace-image-click",
payload: {
  img_index: idx,
  src: imgEl.getAttribute("src") || "",
  alt: imgEl.getAttribute("alt") || "",
  is_logo: isLogoImg(imgEl)
}
    }, "*");
  }
  imgReplaceBtn.addEventListener("mouseenter", function () { if (hideImgBtnTimer) { clearTimeout(hideImgBtnTimer); hideImgBtnTimer = null; } });
  imgReplaceBtn.addEventListener("mouseleave", function () { hideImgBtnTimer = setTimeout(hideReplaceForImg, 180); });
  imgReplaceBtn.addEventListener("click", function (e) {
    e.preventDefault(); e.stopPropagation();
    if (hoveredImgEl) triggerReplaceImg(hoveredImgEl);
  });

  docRoot.appendChild(svg); docRoot.appendChild(hoverBox); docRoot.appendChild(lockedBox); docRoot.appendChild(imgOutline); docRoot.appendChild(imgReplaceBtn); docRoot.appendChild(tagEl);

  function ensureMounted() {
    if (!document.body) return;
    if (!docRoot.parentNode) document.body.appendChild(docRoot);
    if (!shield.parentNode) document.body.appendChild(shield);
  }
  function isUiNode(el) { return !el || el.nodeType !== 1 || Boolean(el.closest && el.closest('[data-webloom-ui="true"]')); }
  function getDocBounds(el) { var r = el.getBoundingClientRect(); return { left: r.left + window.scrollX, top: r.top + window.scrollY, width: r.width, height: r.height }; }
  function buildLabel(el) {
    var tag = el.tagName.toLowerCase();
    if (el.id) return "<" + tag + ' id="' + el.id + '">';
    var cls = (typeof el.className === "string" ? el.className : "").trim().split(/\\s+/).filter(function (c) { return c && c.indexOf("wb-") !== 0 && c.length < 24; }).slice(0, 1);
    return cls.length ? "<" + tag + "." + cls[0] + ">" : "<" + tag + ">";
  }
  function buildSelector(el) {
    var parts = [], cur = el, depth = 0;
    while (cur && cur.nodeType === 1 && cur.tagName.toLowerCase() !== "html" && depth < 5) {
var seg = cur.tagName.toLowerCase();
if (cur.id) { seg += "#" + cur.id; parts.unshift(seg); break; }
var parent = cur.parentElement;
if (parent) {
  var siblings = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === cur.tagName && !isUiNode(c); });
  if (siblings.length > 1) seg += ":nth-of-type(" + (siblings.indexOf(cur) + 1) + ")";
}
parts.unshift(seg); cur = parent; depth++;
    }
    return parts.join(" > ");
  }
  function positionBox(box, el, showTag, labelText) {
    if (!el || !el.isConnected) { box.style.display = "none"; if (showTag) tagEl.style.display = "none"; return; }
    var b = getDocBounds(el);
    box.style.display = "block";
    box.style.left = Math.max(0, b.left - 2) + "px"; box.style.top = Math.max(0, b.top - 2) + "px";
    box.style.width = Math.max(4, b.width + 4) + "px"; box.style.height = Math.max(4, b.height + 4) + "px";
    if (showTag) {
tagEl.textContent = labelText || buildLabel(el); tagEl.style.display = "block";
var tagTop = b.top - 30; if (tagTop < 4) tagTop = b.top + 6;
tagEl.style.top = tagTop + "px"; tagEl.style.left = Math.max(4, Math.min(b.left, document.documentElement.scrollWidth - 200)) + "px";
    }
  }
  function buildSmoothPath(pts, close) {
    if (!pts || pts.length < 2) return "";
    var d = "M " + pts[0].x.toFixed(1) + " " + pts[0].y.toFixed(1);
    for (var i = 1; i < pts.length - 1; i++) {
var xc = (pts[i].x + pts[i + 1].x) / 2, yc = (pts[i].y + pts[i + 1].y) / 2;
d += " Q " + pts[i].x.toFixed(1) + " " + pts[i].y.toFixed(1) + " " + xc.toFixed(1) + " " + yc.toFixed(1);
    }
    var last = pts[pts.length - 1]; d += " L " + last.x.toFixed(1) + " " + last.y.toFixed(1);
    if (close) d += " Z";
    return d;
  }
  function pointInPolygon(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
var xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-6) + xi)) inside = !inside;
    }
    return inside;
  }
  function getPolygonBounds(pts) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
if (pts[i].x < minX) minX = pts[i].x; if (pts[i].y < minY) minY = pts[i].y;
if (pts[i].x > maxX) maxX = pts[i].x; if (pts[i].y > maxY) maxY = pts[i].y;
    }
    return { left: minX, top: minY, right: maxX, bottom: maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }
  function totalPathLength(pts) {
    var len = 0;
    for (var i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return len;
  }
  function findBestElementForLasso(pts) {
    var bounds = getPolygonBounds(pts), polyBoxArea = bounds.width * bounds.height;
    var candidates = document.body.querySelectorAll("section, header, nav, footer, article, aside, main, form, h1, h2, h3, h4, p, img, button, a, ul, ol, li, figure, div");
    var pageArea = Math.max(1, document.documentElement.scrollWidth * document.documentElement.scrollHeight);
    var best = null, bestScore = -1;
    for (var i = 0; i < candidates.length; i++) {
var el = candidates[i]; if (isUiNode(el)) continue;
var tag = el.tagName.toLowerCase(); if (tag === "script" || tag === "style" || tag === "noscript") continue;
var r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 10) continue;
var elLeft = r.left + window.scrollX, elTop = r.top + window.scrollY, elRight = elLeft + r.width, elBottom = elTop + r.height;
var ix = Math.max(0, Math.min(bounds.right, elRight) - Math.max(bounds.left, elLeft));
var iy = Math.max(0, Math.min(bounds.bottom, elBottom) - Math.max(bounds.top, elTop));
var inter = ix * iy; if (inter <= 0) continue;
var elArea = Math.max(1, r.width * r.height), cx = elLeft + r.width / 2, cy = elTop + r.height / 2;
var score = (inter / polyBoxArea) * 0.38 + (inter / elArea) * 0.38 + (pointInPolygon(cx, cy, pts) ? 0.24 : 0);
if (el.id) score += 0.06;
if (tag === "section" || tag === "header" || tag === "nav" || tag === "footer" || tag === "article" || tag === "form") score += 0.05;
if (elArea > pageArea * 0.72) score -= 0.5;
if (score > bestScore) { bestScore = score; best = el; }
    }
    return best;
  }
  function serializeCleanHtml(el) {
    var clone = el.cloneNode(true);
    if (clone.querySelectorAll) clone.querySelectorAll('[data-webloom-ui="true"]').forEach(function (n) { n.remove(); });
    var html = clone.outerHTML || "";
    return html.length > 12000 ? html.slice(0, 12000) + "\\n<!-- truncated -->" : html;
  }
  function sendSelection(el, selectionMode, matchedSummary) {
    var text = (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 260);
    var imgIdx = el.tagName && el.tagName.toLowerCase() === "img" ? getImgIndex(el) : -1;
    window.parent.postMessage({ source: "webloom-inspector", type: "selected", payload: { tag: el.tagName.toLowerCase(), id: el.id || "", label: buildLabel(el), selector: buildSelector(el), text_preview: text, outer_html: serializeCleanHtml(el), selection_mode: selectionMode, matched_summary: matchedSummary || "", img_index: imgIdx, is_logo: el.tagName && el.tagName.toLowerCase() === "img" ? isLogoImg(el) : false } }, "*");
  }
  function clearLocked(notify) {
    lockedEl = null; lockedMode = null; lockedPoints = null; lockedBox.style.display = "none"; lassoPath.style.display = "none"; tagEl.style.display = "none";
    if (notify) window.parent.postMessage({ source: "webloom-inspector", type: "cleared" }, "*");
  }
  function applyMode(nextMode) {
    mode = nextMode || "off"; hoverBox.style.display = "none";
    if (activeTextEl && mode !== "text") finishInlineTextEdit(true);
    if (document.body) {
document.body.style.cursor = (mode === "element") ? "crosshair" : (mode === "text" ? "text" : "");
    }
    shield.style.display = mode === "lasso" ? "block" : "none";
    if (mode === "off") { isDrawing = false; rawPoints = []; }
  }

  /* ---- Direct inline text editing (sandboxed, zero AI call, preserves child tags & icons) ---- */
  var TEXT_EDIT_TAGS = { H1:1, H2:1, H3:1, H4:1, H5:1, H6:1, P:1, A:1, BUTTON:1, SPAN:1, LI:1, LABEL:1, BLOCKQUOTE:1, FIGCAPTION:1, TD:1, TH:1, DT:1, DD:1, STRONG:1, EM:1, SMALL:1, B:1, I:1 };
  var activeTextEl = null;          // Host editable element (e.g. H1, BUTTON, P)
  var activeTextEditNode = null;    // Actual contenteditable node (temp span wrapper OR activeTextEl)
  var activeTextWrapper = null;     // Temporary inline span wrapping a single text node when host has child tags
  var activeTextOriginal = "";      // Normalized textContent of host element before edit
  var activeTextNodeOrigRaw = "";   // Raw nodeValue of the edited text node before edit
  var activeTextNodeIndex = -1;     // Index inside collectEditableTextNodes(host)
  var activeTextIndex = -1;         // Index of host element among same-tag elements

  function normText(s) {
    return String(s || "").replace(/\\u00a0/g, " ").replace(/\\s+/g, " ").trim();
  }

  function collectEditableTextNodes(root) {
    var out = [];
    if (!root || !document.createTreeWalker) return out;
    var walker = document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */, {
acceptNode: function (node) {
  var parent = node.parentElement;
  if (!parent || isUiNode(parent)) return 2 /* REJECT */;
  var pt = parent.tagName ? parent.tagName.toUpperCase() : "";
  if (pt === "SCRIPT" || pt === "STYLE" || pt === "NOSCRIPT" || pt === "SVG") return 2;
  if (parent.closest && parent.closest("svg")) return 2;
  return normText(node.nodeValue).length > 0 ? 1 /* ACCEPT */ : 3 /* SKIP */;
}
    });
    var cur;
    while ((cur = walker.nextNode())) out.push(cur);
    return out;
  }

  function preserveBoundarySpace(origRaw, nextRaw) {
    var lead = /^\\s+/.exec(origRaw);
    var trail = /\\s+$/.exec(origRaw);
    var out = String(nextRaw || "").replace(/\\u00a0/g, " ");
    if (lead && !/^\\s/.test(out) && out.length > 0) out = lead[0] + out;
    if (trail && !/\\s$/.test(out) && out.length > 0) out = out + trail[0];
    return out;
  }

  function findTextNodeFromClick(host, clientX, clientY, target) {
    var nodes = collectEditableTextNodes(host);
    if (!nodes.length) return null;
    if (nodes.length === 1) return nodes[0];

    var rangeNode = null;
    if (document.caretRangeFromPoint) {
var rng = document.caretRangeFromPoint(clientX, clientY);
if (rng && rng.startContainer && rng.startContainer.nodeType === 3) rangeNode = rng.startContainer;
    } else if (document.caretPositionFromPoint) {
var pos = document.caretPositionFromPoint(clientX, clientY);
if (pos && pos.offsetNode && pos.offsetNode.nodeType === 3) rangeNode = pos.offsetNode;
    }
    if (rangeNode && nodes.indexOf(rangeNode) !== -1) return rangeNode;

    // Fallback: pick first editable text node inside the clicked descendant
    if (target && target !== host && host.contains(target)) {
var inside = collectEditableTextNodes(target);
if (inside.length) return inside[0];
    }
    return nodes[0];
  }

  function findEditableTextEl(el) {
    var cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
if (isUiNode(cur)) return null;
if (TEXT_EDIT_TAGS[cur.tagName]) {
  var hasText = collectEditableTextNodes(cur).length > 0;
  if (hasText && cur.children.length <= 4) return cur;
  if (hasText && !cur.querySelector("section,div,article,ul,ol,table")) return cur;
}
cur = cur.parentElement;
    }
    return null;
  }

  function getTagIndex(el) {
    var all = Array.prototype.slice.call(document.querySelectorAll(el.tagName)).filter(function (n) { return !isUiNode(n); });
    return all.indexOf(el);
  }

  function finishInlineTextEdit(save) {
    if (!activeTextEl) return;
    var el = activeTextEl;
    var editNode = activeTextEditNode || el;
    var wrapper = activeTextWrapper;
    var origHostText = activeTextOriginal;
    var origNodeRaw = activeTextNodeOrigRaw;
    var nodeIdx = activeTextNodeIndex;
    var idx = activeTextIndex;

    var editedRaw = String(editNode.textContent || "").replace(/\\u00a0/g, " ");
    var shouldSave = Boolean(save && normText(editedRaw).length > 0 && normText(editedRaw) !== normText(origNodeRaw));
    var finalNodeRaw = shouldSave ? preserveBoundarySpace(origNodeRaw, editedRaw) : origNodeRaw;

    if (wrapper && wrapper.parentNode) {
var replacement = document.createTextNode(finalNodeRaw);
wrapper.parentNode.replaceChild(replacement, wrapper);
    } else {
el.removeAttribute("contenteditable");
el.removeAttribute("data-wb-editing");
el.style.outline = "";
el.style.outlineOffset = "";
el.style.borderRadius = "";
var curNodes = collectEditableTextNodes(el);
if (curNodes[nodeIdx]) {
  curNodes[nodeIdx].nodeValue = finalNodeRaw;
} else if (!shouldSave && el.children.length === 0) {
  el.textContent = origNodeRaw;
}
    }

    var newHostText = normText(el.textContent);

    activeTextEl = null;
    activeTextEditNode = null;
    activeTextWrapper = null;
    activeTextOriginal = "";
    activeTextNodeOrigRaw = "";
    activeTextNodeIndex = -1;
    activeTextIndex = -1;

    if (shouldSave) {
window.parent.postMessage({
  source: "webloom-inspector",
  type: "text-edited",
  payload: {
    tag: el.tagName.toLowerCase(),
    tag_index: idx,
    selector: buildSelector(el),
    original_text: origHostText,
    new_text: newHostText,
    node_edits: [
      {
        node_index: nodeIdx,
        original_node_text: origNodeRaw,
        new_node_text: finalNodeRaw
      }
    ]
  }
}, "*");
    }
  }

  document.addEventListener("blur", function (e) {
    if (activeTextEditNode && e.target === activeTextEditNode) {
finishInlineTextEdit(true);
    }
  }, true);

  document.addEventListener("keydown", function (e) {
    if (activeTextEl) {
if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finishInlineTextEdit(false); return; }
if (e.key === "Enter" && (e.ctrlKey || e.metaKey || ["H1","H2","H3","H4","H5","H6","BUTTON","A","SPAN","LABEL"].indexOf(activeTextEl.tagName) !== -1)) {
  e.preventDefault(); e.stopPropagation(); finishInlineTextEdit(true); return;
}
return;
    }
    if (e.key === "Escape") window.parent.postMessage({ source: "webloom-inspector", type: "escape" }, "*");
  }, true);

  function refreshLocked() {
    if (lockedEl && lockedEl.isConnected) {
lockedBox.className = lockedMode === "lasso" ? "wb-box wb-box-lasso-match" : "wb-box wb-box-locked";
positionBox(lockedBox, lockedEl, true, (lockedMode === "lasso" ? "Lassoed " : "") + buildLabel(lockedEl));
    }
    if (lockedPoints && lockedPoints.length > 1) {
lassoPath.setAttribute("class", "wb-lasso-stroke-locked"); lassoPath.setAttribute("d", buildSmoothPath(lockedPoints, true)); lassoPath.style.display = "block";
    }
  }

  // Intercept clicks for Text, Pick, and Interact relative navigation
  document.addEventListener("click", function (e) {
    if (mode === "text") {
if (activeTextEditNode && (e.target === activeTextEditNode || activeTextEditNode.contains(e.target))) return;
if (activeTextEl) finishInlineTextEdit(true);
var tEl = findEditableTextEl(e.target);
if (!tEl) return;
var textNodes = collectEditableTextNodes(tEl);
if (!textNodes.length) return;
var chosenNode = findTextNodeFromClick(tEl, e.clientX, e.clientY, e.target);
var chosenIdx = textNodes.indexOf(chosenNode);
if (chosenIdx < 0) return;

e.preventDefault(); e.stopPropagation();
hoverBox.style.display = "none"; tagEl.style.display = "none";
activeTextEl = tEl;
activeTextOriginal = normText(tEl.textContent);
activeTextNodeOrigRaw = chosenNode.nodeValue || "";
activeTextNodeIndex = chosenIdx;
activeTextIndex = getTagIndex(tEl);

if (tEl.children.length > 0 && chosenNode.parentNode) {
  // Wrap ONLY the clicked text node so child elements/icons (<svg>, <span>, etc.) cannot be deleted
  var span = document.createElement("span");
  span.setAttribute("data-wb-text-edit", "true");
  span.setAttribute("data-wb-editing", "true");
  span.setAttribute("contenteditable", "plaintext-only");
  if (span.getAttribute("contenteditable") !== "plaintext-only") span.setAttribute("contenteditable", "true");
  span.style.outline = "2px solid " + accent;
  span.style.outlineOffset = "2px";
  span.style.borderRadius = "3px";
  span.textContent = chosenNode.nodeValue || "";
  chosenNode.parentNode.replaceChild(span, chosenNode);
  activeTextWrapper = span;
  activeTextEditNode = span;
  span.focus();
} else {
  activeTextWrapper = null;
  activeTextEditNode = tEl;
  tEl.setAttribute("contenteditable", "plaintext-only");
  if (tEl.getAttribute("contenteditable") !== "plaintext-only") tEl.setAttribute("contenteditable", "true");
  tEl.setAttribute("data-wb-editing", "true");
  tEl.style.outline = "2px solid " + accent;
  tEl.style.outlineOffset = "3px";
  tEl.style.borderRadius = "4px";
  tEl.focus();
}
return;
    }
    if (mode === "element") {
ensureMounted();
var target = document.elementFromPoint(e.clientX, e.clientY);
if (!target || isUiNode(target) || target === document.body || target === document.documentElement) return;
e.preventDefault(); e.stopPropagation();
lockedPoints = null; lassoPath.style.display = "none"; lockedEl = target; lockedMode = "element";
hoverBox.style.display = "none"; lockedBox.className = "wb-box wb-box-locked";
positionBox(lockedBox, lockedEl, true, buildLabel(lockedEl));
sendSelection(lockedEl, "element", "");
return;
    }
    if (mode === "off") {
var imgTarget = e.target && e.target.closest ? e.target.closest("img") : null;
var link = e.target && e.target.closest ? e.target.closest("a[href]") : null;
if (imgTarget && !isUiNode(imgTarget) && !link) {
  e.preventDefault(); e.stopPropagation();
  triggerReplaceImg(imgTarget);
  return;
}
if (link) {
  var href = (link.getAttribute("href") || "").trim();
  if (href && !/^(https?:|mailto:|tel:|#|javascript:|data:|vbscript:|\\/\\/)/i.test(href) && href.indexOf("..") === -1 && /\\.html?(#|$)/i.test(href)) {
    e.preventDefault();
    var cleanHref = href.replace(/^\\.\\//, "").split("#")[0].split("?")[0];
    window.parent.postMessage({ source: "webloom-inspector", type: "navigate", href: cleanHref }, "*");
  }
}
    }
  }, true);

  document.addEventListener("mousemove", function (e) {
    ensureMounted();
    var under = document.elementFromPoint(e.clientX, e.clientY);
    if (mode === "off" || mode === "text") {
if (under === imgReplaceBtn || (imgReplaceBtn.contains && imgReplaceBtn.contains(under))) return;
var hoverImg = under && under.closest ? under.closest("img") : null;
if (hoverImg && !isUiNode(hoverImg)) {
  showReplaceForImg(hoverImg);
} else if (hoveredImgEl && !hideImgBtnTimer) {
  hideImgBtnTimer = setTimeout(hideReplaceForImg, 220);
}
    } else {
hideReplaceForImg();
    }
    if (mode !== "element" && mode !== "text") return;
    if (mode === "text") {
if (activeTextEl) { hoverBox.style.display = "none"; tagEl.style.display = "none"; return; }
var te = findEditableTextEl(under);
if (!te) { hoverBox.style.display = "none"; tagEl.style.display = "none"; return; }
positionBox(hoverBox, te, true, "Edit text · " + buildLabel(te));
return;
    }
    var target = under;
    if (!target || isUiNode(target) || target === document.body || target === document.documentElement) { hoverBox.style.display = "none"; if (!lockedEl) tagEl.style.display = "none"; return; }
    positionBox(hoverBox, target, !lockedEl, buildLabel(target));
  }, true);

  shield.addEventListener("pointerdown", function (e) {
    if (mode !== "lasso") return;
    ensureMounted(); e.preventDefault(); isDrawing = true; lockedEl = null; lockedMode = null; lockedPoints = null;
    lockedBox.style.display = "none"; tagEl.style.display = "none";
    rawPoints = [{ x: e.clientX + window.scrollX, y: e.clientY + window.scrollY }];
    lassoPath.setAttribute("class", "wb-lasso-stroke-live"); lassoPath.setAttribute("fill", "none"); lassoPath.setAttribute("d", ""); lassoPath.style.display = "block";
    try { shield.setPointerCapture(e.pointerId); } catch (err) {}
  });
  shield.addEventListener("pointermove", function (e) {
    if (!isDrawing) return;
    var x = e.clientX + window.scrollX, y = e.clientY + window.scrollY, last = rawPoints[rawPoints.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= 3.5) { rawPoints.push({ x: x, y: y }); lassoPath.setAttribute("d", buildSmoothPath(rawPoints, false)); }
  });
  shield.addEventListener("pointerup", function (e) {
    if (!isDrawing) return;
    isDrawing = false; try { shield.releasePointerCapture(e.pointerId); } catch (err) {}
    if (rawPoints.length < 4 || totalPathLength(rawPoints) < 26) {
lassoPath.style.display = "none"; shield.style.display = "none";
var hit = document.elementFromPoint(e.clientX, e.clientY);
shield.style.display = mode === "lasso" ? "block" : "none";
if (hit && !isUiNode(hit) && hit !== document.body && hit !== document.documentElement) {
  lockedEl = hit; lockedMode = "element"; lockedPoints = null; lockedBox.className = "wb-box wb-box-locked";
  positionBox(lockedBox, lockedEl, true, buildLabel(lockedEl)); sendSelection(lockedEl, "element", "");
}
return;
    }
    lockedPoints = rawPoints.slice();
    lassoPath.setAttribute("class", "wb-lasso-stroke-locked"); lassoPath.setAttribute("fill", "url(#wbLassoFill)");
    lassoPath.setAttribute("d", buildSmoothPath(lockedPoints, true)); lassoPath.style.display = "block";
    var match = findBestElementForLasso(lockedPoints);
    if (match) {
lockedEl = match; lockedMode = "lasso"; lockedBox.className = "wb-box wb-box-lasso-match";
positionBox(lockedBox, lockedEl, true, "Lassoed " + buildLabel(lockedEl));
var innerTags = [];
match.querySelectorAll("h1,h2,h3,p,button,a,img").forEach(function (n) {
  if (innerTags.length >= 5 || isUiNode(n)) return;
  var nr = n.getBoundingClientRect();
  if (pointInPolygon(nr.left + window.scrollX + nr.width / 2, nr.top + window.scrollY + nr.height / 2, lockedPoints)) innerTags.push(n.tagName.toLowerCase());
});
sendSelection(lockedEl, "lasso", innerTags.join(", "));
    } else {
window.parent.postMessage({ source: "webloom-inspector", type: "cleared" }, "*");
    }
  });

  function reportViewport() {
    window.parent.postMessage({ source: "webloom-inspector", type: "viewport-info", innerWidth: window.innerWidth, innerHeight: window.innerHeight }, "*");
  }
  window.addEventListener("resize", function () { refreshLocked(); reportViewport(); });
  window.addEventListener("scroll", refreshLocked, true);
  window.addEventListener("message", function (e) {
    if (e.source !== window.parent) return;
    var msg = e.data;
    if (!msg || typeof msg !== "object" || msg.source !== "webloom-host") return;
    ensureMounted();
    if (msg.type === "set-mode" && (msg.mode === "off" || msg.mode === "text" || msg.mode === "element" || msg.mode === "lasso")) {
      applyMode(msg.mode);
    } else if (msg.type === "clear-selection") {
      clearLocked(false);
    } else if (msg.type === "set-accent" && typeof msg.accent === "string" && /^#[0-9a-fA-F]{3,8}$/.test(msg.accent)) {
      accent = msg.accent;
      docRoot.style.setProperty("--wb-accent", accent);
    } else if (msg.type === "get-viewport") {
      reportViewport();
    }
  });
  function boot() { ensureMounted(); reportViewport(); window.parent.postMessage({ source: "webloom-inspector", type: "ready" }, "*"); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
<\/script>`;
}

function resolvePreviewAssets(html, projectId) {
  const assets = projectImages[projectId] || [];
  if (!assets.length) return html;
  let out = html;
  for (const img of assets) {
    const dataUrl = imageDataUrlCache[img.id];
    if (!dataUrl || !img.path) continue;
    const escaped = img.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(src=["'])(?:\\./)?${escaped}(["'])`, "gi"), `$1${dataUrl}$2`);
  }
  return out;
}

function injectInspector(html) {
  if (!html) return "";
  const withViewport = typeof ensureViewportMeta === "function" ? ensureViewportMeta(html) : html;
  const withAssets = resolvePreviewAssets(withViewport, activeProjectId);
  const snippet = buildInspectorSnippet(THEME_ACCENTS[currentTheme] || "#4f46e5");
  if (/<\/body>(?![\s\S]*<\/body>)/i.test(withAssets)) {
    return withAssets.replace(/<\/body>(?![\s\S]*<\/body>)/i, snippet + "\n</body>");
  }
  return withAssets + snippet;
}

function postToIframe(msg) {
  try {
    // Sandboxed srcdoc iframes without allow-same-origin have opaque origin "null", so "*" is required here;
    // both sides strictly validate event.source and the message envelope.
    if (previewIframe.contentWindow) previewIframe.contentWindow.postMessage({ source: "webloom-host", ...msg }, "*");
  } catch {}
}

