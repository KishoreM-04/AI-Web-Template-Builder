/* Webloom Studio — Main Workspace Controller */

/* ========= State ========= */
let currentTheme = document.documentElement.getAttribute("data-theme") || "light";
let projects = [];
let projectImages = {}; // { [projectId]: [ { id, projectId, path, name, mimeType, blob, size, width, height, createdAt } ] }
let imageDataUrlCache = {}; // { [imageId]: dataUrl } for preview srcdoc injection only
let activeProjectId = null;
let dbInstance = null;
let storageFailed = false;
let sidebarOpen = true;
let sidebarView = "chat"; // "chat" | "projects"
let mobilePane = "chat"; // "chat" | "preview" | "code" | "projects"
let errorRetryTask = null; // scoped retry context { projectId, prompt, mode, uiKind, target }
let replacingImgIndex = null;
let promptAttachments = []; // [ { id, path, name, role: "logo"|"photo", size, width, height, dataUrl } ]
let quickReplaceTarget = null; // { imgIndex, src, alt, isLogo }
let renamingProjectId = null;
let deletingProjectId = null;
let activeTab = "preview";
let codeViewMode = "select";
let activeDevice = ALL_DEVICES[0];
let isLandscape = false;
let fitZoom = true;
let selectMode = "off"; // "off" | "text" | "element" | "lasso"
let selectedTarget = null;
let isBusy = false;
let activeTask = null;
let taskQueue = [];
let measuredIframeDims = null;
let elapsedTimer = null;
let elapsedStart = 0;

// Code editor selection state
let codeLinesArray = [];
let codeSelAnchor = null;
let codeSelStart = null;
let codeSelEnd = null;
let isDraggingLines = false;

// Reveal animation
let revealCleanupTimer = null;
let pendingReveal = false;

/* ========= DOM Refs ========= */
const btnToggleProjects = document.getElementById("btn-toggle-projects");
const sidebarPanel = document.getElementById("sidebar-panel");
const sidebarProjectMonogram = document.getElementById("sidebar-project-monogram");
const btnProjectsExpand = document.getElementById("btn-projects-expand");
const btnProjectsPill = document.getElementById("btn-projects-pill");
const projectsCountBadge = document.getElementById("projects-count-badge");
const projectsManagerView = document.getElementById("projects-manager-view");
const chatView = document.getElementById("chat-view");
const btnBackToChat = document.getElementById("btn-back-to-chat");
const btnNewProject = document.getElementById("btn-new-project");
const btnNewProjectInline = document.getElementById("btn-new-project-inline");
const projectSearchWrap = document.getElementById("project-search-wrap");
const projectSearch = document.getElementById("project-search");
const projectsList = document.getElementById("projects-list");
const btnProjectBreadcrumb = document.getElementById("btn-project-breadcrumb");

const sidebarHeading = document.getElementById("sidebar-heading");
const sidebarSubheading = document.getElementById("sidebar-subheading");
const btnClearHistory = document.getElementById("btn-clear-history");
const resetConfirmModal = document.getElementById("reset-confirm-modal");
const resetConfirmProjectName = document.getElementById("reset-confirm-project-name");
const resetConfirmDetail = document.getElementById("reset-confirm-detail");
const btnCloseResetModal = document.getElementById("btn-close-reset-modal");
const btnCancelReset = document.getElementById("btn-cancel-reset");
const btnConfirmReset = document.getElementById("btn-confirm-reset");
const starterView = document.getElementById("starter-view");
const historyList = document.getElementById("history-list");
const thinkingBubble = document.getElementById("thinking-bubble");
const thinkingBubbleTitle = document.getElementById("thinking-bubble-title");
const thinkingBubbleSub = document.getElementById("thinking-bubble-sub");
const progressStepsEl = document.getElementById("progress-steps");
const storageWarning = document.getElementById("storage-warning");
const storageWarningMsg = document.getElementById("storage-warning-msg");
const btnDismissStorageWarn = document.getElementById("btn-dismiss-storage-warn");
const thinkingTimer = document.getElementById("thinking-timer");

const suggestionsGlobal = document.getElementById("suggestions-global");
const suggestionsTarget = document.getElementById("suggestions-target");
const composerTargetChip = document.getElementById("composer-target-chip");
const chipModeLabel = document.getElementById("chip-mode-label");
const chipTargetLabel = document.getElementById("chip-target-label");
const composerInput = document.getElementById("composer-input");
const composerCard = document.getElementById("composer-card");
const composerAttachments = document.getElementById("composer-attachments");
const btnAttachPromptImage = document.getElementById("btn-attach-prompt-image");
const inputPromptImage = document.getElementById("input-prompt-image");
const btnFloatReplaceImg = document.getElementById("btn-float-replace-img");
const quickReplaceModal = document.getElementById("quick-replace-modal");
const btnCloseQr = document.getElementById("btn-close-qr");
const qrError = document.getElementById("qr-error");
const qrRoleBadge = document.getElementById("qr-role-badge");
const qrTitle = document.getElementById("qr-title");
const qrCurrentPreview = document.getElementById("qr-current-preview");
const qrCurrentSrc = document.getElementById("qr-current-src");
const qrDropzone = document.getElementById("qr-dropzone");
const inputQrFile = document.getElementById("input-qr-file");
const qrLibrarySection = document.getElementById("qr-library-section");
const qrLibraryGrid = document.getElementById("qr-library-grid");
const composerHint = document.getElementById("composer-hint");
const btnRegenerate = document.getElementById("btn-regenerate");
const btnStopTask = document.getElementById("btn-stop-task");
const btnStopBubble = document.getElementById("btn-stop-bubble");
const btnStopPill = document.getElementById("btn-stop-pill");
const queuePanel = document.getElementById("queue-panel");
const queueCountLabel = document.getElementById("queue-count-label");
const queueList = document.getElementById("queue-list");
const btnClearQueue = document.getElementById("btn-clear-queue");
const toastStack = document.getElementById("toast-stack");
const btnSend = document.getElementById("btn-send");
const sendSpinner = document.getElementById("send-spinner");
const sendLabel = document.getElementById("send-label");
const sendArrow = document.getElementById("send-arrow");

const errorBanner = document.getElementById("error-banner");
const errorTitle = document.getElementById("error-title");
const errorMessage = document.getElementById("error-message");
const errorActions = document.getElementById("error-actions");
const btnRetryRequest = document.getElementById("btn-retry-request");
const btnDismissError = document.getElementById("btn-dismiss-error");

const workingPill = document.getElementById("working-pill");
const workingPillText = document.getElementById("working-pill-text");
const workingPillTime = document.getElementById("working-pill-time");
const toolbarProgress = document.getElementById("toolbar-progress");
const codeProgress = document.getElementById("code-progress");

const tabPreview = document.getElementById("tab-preview");
const tabCode = document.getElementById("tab-code");
const studioToolbar = document.getElementById("studio-toolbar");
const previewPagesBar = document.getElementById("preview-pages-bar");
const previewPane = document.getElementById("preview-pane");
const codePane = document.getElementById("code-pane");

const themePickerRoot = document.getElementById("theme-picker-root");
const btnThemeMenu = document.getElementById("btn-theme-menu");
const themePopover = document.getElementById("theme-popover");
const themeOptions = document.getElementById("theme-options");
const themeActiveSwatch = document.getElementById("theme-active-swatch");
const themeActiveLabel = document.getElementById("theme-active-label");

const devicePickerRoot = document.getElementById("device-picker-root");
const btnDeviceMenu = document.getElementById("btn-device-menu");
const devicePopover = document.getElementById("device-popover");
const deviceOptions = document.getElementById("device-options");
const deviceActiveName = document.getElementById("device-active-name");
const deviceActiveDims = document.getElementById("device-active-dims");
const customWidthInput = document.getElementById("custom-width");
const customHeightInput = document.getElementById("custom-height");
const btnApplyCustom = document.getElementById("btn-apply-custom");
const btnRotate = document.getElementById("btn-rotate");
const btnZoomToggle = document.getElementById("btn-zoom-toggle");
const zoomLabel = document.getElementById("zoom-label");

const modeOffBtn = document.getElementById("mode-off");
const modeTextBtn = document.getElementById("mode-text");
const modeElementBtn = document.getElementById("mode-element");
const modeLassoBtn = document.getElementById("mode-lasso");
const btnImages = document.getElementById("btn-images");
const btnHelpTip = document.getElementById("btn-help-tip");
const firstTimeTip = document.getElementById("first-time-tip");
const btnCloseTip = document.getElementById("btn-close-tip");
const btnGotItTip = document.getElementById("btn-got-it-tip");
const imagesModal = document.getElementById("images-modal");
const btnCloseImages = document.getElementById("btn-close-images");
const imagesModalError = document.getElementById("images-modal-error");
const pageImagesList = document.getElementById("page-images-list");
const pageImagesEmpty = document.getElementById("page-images-empty");
const projectAssetsList = document.getElementById("project-assets-list");
const projectAssetsEmpty = document.getElementById("project-assets-empty");
const inputUploadLibrary = document.getElementById("input-upload-library");
const inputReplaceImage = document.getElementById("input-replace-image");
const selectModeBanner = document.getElementById("select-mode-banner");
const selectModeHintText = document.getElementById("select-mode-hint-text");

const floatingEditBar = document.getElementById("floating-edit-bar");
const floatTargetKind = document.getElementById("float-target-kind");
const floatTargetLabel = document.getElementById("float-target-label");
const floatEditInput = document.getElementById("float-edit-input");
const btnFloatApply = document.getElementById("btn-float-apply");
const btnClearTargetSidebar = document.getElementById("btn-clear-target-sidebar");
const btnClearTargetFloat = document.getElementById("btn-clear-target-float");

const emptyState = document.getElementById("empty-state");
const previewWrapper = document.getElementById("preview-wrapper");
const viewportMetaFile = document.getElementById("viewport-meta-file");
const viewportMetaName = document.getElementById("viewport-meta-name");
const viewportMetaDims = document.getElementById("viewport-meta-dims");
const viewportMetaScale = document.getElementById("viewport-meta-scale");
const iframeStage = document.getElementById("iframe-stage");
const iframeShell = document.getElementById("iframe-shell");
const iframeRevealLayer = document.getElementById("iframe-reveal-layer");
const deviceBezelTop = document.getElementById("device-bezel-top");
const deviceBezelBottom = document.getElementById("device-bezel-bottom");
const previewIframe = document.getElementById("preview-iframe");

const btnToggleExplorer = document.getElementById("btn-toggle-explorer");
const ideExplorerPanel = document.getElementById("ide-explorer-panel");
const ideExplorerBackdrop = document.getElementById("ide-explorer-backdrop");
const mobilePreviewDot = document.getElementById("mobile-preview-dot");
const btnAddFile = document.getElementById("btn-add-file");
const newFileForm = document.getElementById("new-file-form");
const newFileInput = document.getElementById("new-file-input");
const ideFileList = document.getElementById("ide-file-list");
const ideTabsStrip = document.getElementById("ide-tabs-strip");
const codeStats = document.getElementById("code-stats");
const codeModeSelectBtn = document.getElementById("code-mode-select");
const codeModeRawBtn = document.getElementById("code-mode-raw");
const btnSaveRawCode = document.getElementById("btn-save-raw-code");
const btnDownloadFile = document.getElementById("btn-download-file");
const btnCopyCode = document.getElementById("btn-copy-code");
const codeLinesContainer = document.getElementById("code-lines-container");
const codeEmptyMsg = document.getElementById("code-empty-msg");
const codeLinesEl = document.getElementById("code-lines");
const codeRawEditor = document.getElementById("code-raw-editor");

const btnCopy = document.getElementById("btn-copy");
const copyLabel = document.getElementById("copy-label");
const btnDownload = document.getElementById("btn-download");
const downloadLabel = document.getElementById("download-label");
const exportPickerRoot = document.getElementById("export-picker-root");
const btnExportMenu = document.getElementById("btn-export-menu");
const exportPopover = document.getElementById("export-popover");
const btnExportDefault = document.getElementById("btn-export-default");
const btnExportStandaloneZip = document.getElementById("btn-export-standalone-zip");
const btnExportActiveHtml = document.getElementById("btn-export-active-html");
const btnExportStandaloneCss = document.getElementById("btn-export-standalone-css");


/* ========= Unified Sidebar: Chat & Full-Height Projects Manager ========= */
const MONOGRAM_GRADIENTS = [
  "linear-gradient(135deg, #6366f1, #06b6d4)",
  "linear-gradient(135deg, #f43f5e, #fb923c)",
  "linear-gradient(135deg, #10b981, #0ea5e9)",
  "linear-gradient(135deg, #8b5cf6, #ec4899)",
  "linear-gradient(135deg, #f59e0b, #ef4444)",
  "linear-gradient(135deg, #14b8a6, #6366f1)",
];

function projectVisual(name) {
  const clean = String(name || "N").trim();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  const words = clean.split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0][0] + words[1][0]).toUpperCase()
    : clean.slice(0, 2).toUpperCase();
  return { initials: initials || "NP", gradient: MONOGRAM_GRADIENTS[hash % MONOGRAM_GRADIENTS.length] };
}

function duplicateProject(proj) {
  const copy = {
    id: uid("proj"),
    name: `${proj.name} Copy`.slice(0, 48),
    files: JSON.parse(JSON.stringify(proj.files || {})),
    activeFile: proj.activeFile || "index.html",
    openTabs: Array.isArray(proj.openTabs) ? [...proj.openTabs] : [],
    history: JSON.parse(JSON.stringify(proj.history || [])),
    activeHistoryId: proj.activeHistoryId || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  projects.unshift(copy);
  activeProjectId = copy.id;
  saveProjects();
  setSidebarView("chat");
  renderActiveProject(false);
}

function setSidebarOpen(open) {
  sidebarOpen = open;
  sidebarPanel.classList.toggle("hidden", !open);
  sidebarPanel.classList.toggle("flex", open);
  if (getActiveHtml() && activeTab === "preview") {
    requestAnimationFrame(() => applyViewportLayout());
  }
}

function setMobilePane(pane) {
  mobilePane = pane;
  document.body.setAttribute("data-mobile-pane", pane);
  document.querySelectorAll("[data-mobile-nav]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-mobile-nav") === pane);
  });
  if (pane === "preview") {
    mobilePreviewDot.classList.add("hidden");
    setTab("preview");
    if (getActiveHtml()) scheduleViewportLayout();
  } else if (pane === "code") {
    setTab("code");
  } else if (pane === "projects") {
    setSidebarView("projects");
  } else {
    setSidebarView("chat");
  }
}

function setExplorerDrawerOpen(open) {
  ideExplorerPanel.classList.toggle("is-open", open);
  ideExplorerBackdrop.classList.toggle("is-open", open);
}

function setSidebarView(view) {
  sidebarView = view === "projects" ? "projects" : "chat";
  const isProjects = sidebarView === "projects";
  projectsManagerView.classList.toggle("hidden", !isProjects);
  projectsManagerView.classList.toggle("flex", isProjects);
  chatView.classList.toggle("hidden", isProjects);
  chatView.classList.toggle("flex", !isProjects);
  btnProjectsExpand.setAttribute("aria-expanded", String(isProjects));
  btnProjectsPill.className = isProjects
    ? "tool-active inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition"
    : "btn-outline-theme inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition";
  if (isProjects) {
    renderProjectsRail();
  }
  if (window.innerWidth < 1024 && (mobilePane === "chat" || mobilePane === "projects")) {
    const next = isProjects ? "projects" : "chat";
    mobilePane = next;
    document.body.setAttribute("data-mobile-pane", next);
    document.querySelectorAll("[data-mobile-nav]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-mobile-nav") === next);
    });
  }
}

function renderProjectsRail() {
  const query = (projectSearch.value || "").trim().toLowerCase();
  projectSearchWrap.classList.toggle("hidden", projects.length < 2);
  projectsCountBadge.textContent = String(projects.length);

  const activeProj = getActiveProject();
  if (activeProj) {
    const vis = projectVisual(activeProj.name);
    sidebarProjectMonogram.textContent = vis.initials;
    sidebarProjectMonogram.style.background = vis.gradient;
  }

  const filtered = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .filter((p) => {
      if (!query) return true;
      if (p.name.toLowerCase().includes(query)) return true;
      return Object.keys(p.files || {}).some((fn) => fn.toLowerCase().includes(query));
    });

  projectsList.innerHTML = "";

  if (filtered.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "rounded-2xl border border-dashed border-theme px-4 py-8 text-center text-xs text-theme-muted";
    emptyLi.textContent = "No projects match your search.";
    projectsList.appendChild(emptyLi);
    return;
  }

  filtered.forEach((proj) => {
    const isActive = proj.id === activeProjectId;
    const fileKeys = sortedFileKeys(proj.files);
    const pageCount = fileKeys.length;
    const verCount = (proj.history || []).length;
    const vis = projectVisual(proj.name);

    const li = document.createElement("li");
    li.className = "group rounded-2xl border transition " +
      (isActive
        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-sm"
        : "surface-2 border-theme hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-3)]");

    if (renamingProjectId === proj.id) {
      const wrap = document.createElement("div");
      wrap.className = "p-2.5";
      const input = document.createElement("input");
      input.type = "text";
      input.value = proj.name;
      input.className = "input-theme w-full rounded-xl px-3 py-2 text-xs font-medium";
      const finish = () => {
        const next = input.value.trim();
        if (next) {
          proj.name = next.slice(0, 48);
          proj.hasCustomName = true;
        }
        renamingProjectId = null;
        saveProjects();
        renderProjectsRail();
        syncHeaderBreadcrumb();
        syncComposerState();
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") finish();
        if (e.key === "Escape") { renamingProjectId = null; renderProjectsRail(); }
      });
      input.addEventListener("blur", finish);
      wrap.appendChild(input);
      li.appendChild(wrap);
      projectsList.appendChild(li);
      requestAnimationFrame(() => { input.focus(); input.select(); });
      return;
    }

    const card = document.createElement("div");
    card.className = "cursor-pointer rounded-2xl p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-[-2px]";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", `Open project ${proj.name}${isActive ? " (active)" : ""}`);
    if (isActive) card.setAttribute("aria-current", "true");
    const openProj = () => {
      if (proj.id !== activeProjectId) switchProject(proj.id);
      setSidebarView("chat");
    };
    card.addEventListener("click", openProj);
    card.addEventListener("keydown", (e) => {
      if (e.target !== card) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProj();
      }
    });

    const top = document.createElement("div");
    top.className = "flex items-start justify-between gap-2.5";

    const left = document.createElement("div");
    left.className = "flex min-w-0 flex-1 items-center gap-2.5";

    const badge = document.createElement("span");
    badge.className = "project-monogram h-9 w-9 shrink-0 rounded-xl text-[11px] shadow-sm";
    badge.style.background = vis.gradient;
    badge.textContent = vis.initials;
    left.appendChild(badge);

    const info = document.createElement("div");
    info.className = "min-w-0 flex-1";
    const titleRow = document.createElement("div");
    titleRow.className = "flex items-center gap-1.5";
    const title = document.createElement("p");
    title.className = "truncate text-[13px] font-semibold leading-tight text-theme-primary";
    title.textContent = proj.name;
    titleRow.appendChild(title);
    if (isActive) {
      const dot = document.createElement("span");
      dot.className = "h-1.5 w-1.5 shrink-0 rounded-full";
      dot.style.backgroundColor = "var(--accent)";
      dot.title = "Active project";
      titleRow.appendChild(dot);
    }
    const projRunning = Boolean(activeTask && activeTask.projectId === proj.id);
    const projQueuedCount = taskQueue.filter((q) => q.projectId === proj.id).length;
    if (projRunning) {
      const orb = document.createElement("span");
      orb.className = "ai-orb h-2.5 w-2.5 shrink-0 rounded-full";
      orb.title = "Generating in background";
      titleRow.appendChild(orb);
    } else if (projQueuedCount > 0) {
      const qBadge = document.createElement("span");
      qBadge.className = "surface-3 shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold text-theme-muted";
      qBadge.textContent = `${projQueuedCount} queued`;
      titleRow.appendChild(qBadge);
    }

    const meta = document.createElement("p");
    meta.className = "mt-0.5 truncate text-[11px] text-theme-muted";
    meta.textContent = pageCount > 0
      ? `${pageCount} page${pageCount > 1 ? "s" : ""} · ${verCount} update${verCount !== 1 ? "s" : ""} · ${relativeTime(proj.updatedAt)}`
      : `Empty · ${relativeTime(proj.updatedAt)}`;
    info.appendChild(titleRow);
    info.appendChild(meta);
    left.appendChild(info);

    // Always visible & discoverable on touch devices; subtly enhanced on desktop hover/focus
    const actions = document.createElement("div");
    actions.className = "flex shrink-0 items-center gap-0.5 opacity-100 transition md:opacity-75 md:group-hover:opacity-100 md:group-focus-within:opacity-100";

    if (deletingProjectId === proj.id) {
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.textContent = "Delete?";
      confirmBtn.setAttribute("aria-label", `Confirm delete ${proj.name}`);
      confirmBtn.className = "touch-target rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700";
      confirmBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteProject(proj.id);
      });
      actions.appendChild(confirmBtn);
    } else {
      const renBtn = document.createElement("button");
      renBtn.type = "button";
      renBtn.title = "Rename";
      renBtn.setAttribute("aria-label", `Rename ${proj.name}`);
      renBtn.className = "touch-target inline-flex items-center justify-center rounded-lg p-1.5 text-theme-muted hover:bg-black/10 hover:text-theme-primary";
      renBtn.innerHTML = '<svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>';
      renBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        renamingProjectId = proj.id;
        renderProjectsRail();
      });

      const dupBtn = document.createElement("button");
      dupBtn.type = "button";
      dupBtn.title = "Duplicate";
      dupBtn.setAttribute("aria-label", `Duplicate ${proj.name}`);
      dupBtn.className = "touch-target inline-flex items-center justify-center rounded-lg p-1.5 text-theme-muted hover:bg-black/10 hover:text-theme-primary";
      dupBtn.innerHTML = '<svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
      dupBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        duplicateProject(proj);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.title = "Delete";
      delBtn.setAttribute("aria-label", `Delete ${proj.name}`);
      delBtn.className = "touch-target inline-flex items-center justify-center rounded-lg p-1.5 text-theme-muted hover:bg-rose-500/15 hover:text-rose-500";
      delBtn.innerHTML = '<svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deletingProjectId = proj.id;
        renderProjectsRail();
        setTimeout(() => {
          if (deletingProjectId === proj.id) { deletingProjectId = null; renderProjectsRail(); }
        }, 3500);
      });

      actions.appendChild(renBtn);
      actions.appendChild(dupBtn);
      actions.appendChild(delBtn);
    }

    top.appendChild(left);
    top.appendChild(actions);
    card.appendChild(top);

    if (pageCount > 0) {
      const pills = document.createElement("div");
      pills.className = "mt-2.5 flex flex-wrap gap-1";
      fileKeys.slice(0, 3).forEach((fname) => {
        const chip = document.createElement("button");
        chip.type = "button";
        const isCurrentFile = isActive && proj.activeFile === fname;
        chip.className = "rounded-md px-2 py-0.5 font-mono text-[10px] font-medium transition " +
          (isCurrentFile ? "btn-accent" : "surface border border-theme text-theme-secondary hover:text-theme-primary");
        chip.textContent = fname;
        chip.addEventListener("click", (e) => {
          e.stopPropagation();
          if (proj.id !== activeProjectId) switchProject(proj.id);
          setActiveFile(fname, true);
          setSidebarView("chat");
        });
        pills.appendChild(chip);
      });
      if (fileKeys.length > 3) {
        const more = document.createElement("span");
        more.className = "px-1 py-0.5 font-mono text-[10px] text-theme-muted";
        more.textContent = `+${fileKeys.length - 3}`;
        pills.appendChild(more);
      }
      card.appendChild(pills);
    }

    li.appendChild(card);
    projectsList.appendChild(li);
  });
}

function syncHeaderBreadcrumb() {
  const p = getActiveProject();
  const crumbSpan = btnProjectBreadcrumb.querySelector("span");
  if (crumbSpan) crumbSpan.textContent = p ? p.name : "New Project";
  else btnProjectBreadcrumb.textContent = p ? p.name : "New Project";
}

function switchProject(projectId) {
  activeProjectId = projectId;
  deletingProjectId = null;
  clearSelection(false);
  clearError();
  composerInput.value = "";
  composerInput.style.height = "auto";
  saveProjects();
  renderActiveProject(false);
  // Keep background thinking indicator synced to the active task's project
  if (isBusy && activeTask) {
    const isCurrent = activeTask.projectId === activeProjectId;
    thinkingBubble.classList.toggle("hidden", !isCurrent);
    thinkingBubble.classList.toggle("flex", isCurrent);
  }
}

function deleteProject(projectId) {
  deletingProjectId = null;
  projects = projects.filter((p) => p.id !== projectId);
  delete projectImages[projectId];
  dbDeleteProject(projectId);
  if (projects.length === 0) {
    createProject("New Project");
  } else if (activeProjectId === projectId) {
    activeProjectId = projects[0].id;
  }
  saveProjects();
  renderActiveProject(false);
}

/* ========= Multi-Page File Management (IDE Explorer + Preview Pills) ========= */
function setActiveFile(filename, animateReveal = false) {
  const p = getActiveProject();
  if (!p || !p.files || !(filename in p.files)) return;
  p.activeFile = filename;
  if (!Array.isArray(p.openTabs)) p.openTabs = [];
  if (!p.openTabs.includes(filename)) p.openTabs.push(filename);
  clearSelection(true);
  saveProjects();
  renderPreviewPagesBar();
  renderIdeExplorer();
  renderActiveFileContent(animateReveal);
  syncComposerState();
}

function renderPreviewPagesBar() {
  const p = getActiveProject();
  const keys = p ? sortedFileKeys(p.files) : [];
  if (keys.length <= 1) {
    previewPagesBar.classList.add("hidden");
    previewPagesBar.classList.remove("flex");
    return;
  }
  previewPagesBar.classList.remove("hidden");
  previewPagesBar.classList.add("flex");
  previewPagesBar.innerHTML = "";

  keys.forEach((fname) => {
    const active = fname === p.activeFile;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition " +
      (active ? "pill-active" : "btn-ghost-theme");
    btn.innerHTML = `<span class="h-1.5 w-1.5 rounded-full" style="background-color: ${active ? "var(--accent)" : "var(--text-muted)"}; opacity:${active ? 1 : 0.4};"></span>`;
    const span = document.createElement("span");
    span.textContent = fname;
    btn.appendChild(span);
    btn.addEventListener("click", () => setActiveFile(fname, true));
    previewPagesBar.appendChild(btn);
  });

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.title = "Add a new page via chat";
  addBtn.className = "btn-ghost-theme ml-1 inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium";
  addBtn.textContent = "+ Page";
  addBtn.addEventListener("click", () => {
    composerInput.value = "Add a new separate ";
    composerInput.focus();
  });
  previewPagesBar.appendChild(addBtn);
}

function renderIdeExplorer() {
  const p = getActiveProject();
  const keys = p ? sortedFileKeys(p.files) : [];
  ideFileList.innerHTML = "";
  ideTabsStrip.innerHTML = "";

  if (!p || keys.length === 0) return;

  // File list in sidebar
  keys.forEach((fname) => {
    const active = fname === p.activeFile;
    const lineCount = (p.files[fname] || "").split("\n").length;
    const li = document.createElement("li");
    const row = document.createElement("div");
    row.className = "ide-file-item group flex cursor-pointer items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-[12px] " + (active ? "is-active" : "");
    row.addEventListener("click", () => {
      setActiveFile(fname, false);
      if (window.innerWidth < 768) setExplorerDrawerOpen(false);
    });

    const left = document.createElement("div");
    left.className = "flex min-w-0 items-center gap-1.5";
    left.innerHTML = '<svg class="h-3.5 w-3.5 shrink-0 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
    const nameEl = document.createElement("span");
    nameEl.className = "truncate font-mono text-[11.5px]";
    nameEl.textContent = fname;
    left.appendChild(nameEl);

    const right = document.createElement("div");
    right.className = "flex shrink-0 items-center gap-1";
    const lnSpan = document.createElement("span");
    lnSpan.className = "font-mono text-[10px] opacity-45 group-hover:hidden";
    lnSpan.textContent = lineCount;
    right.appendChild(lnSpan);

    if (keys.length > 1) {
      const del = document.createElement("button");
      del.type = "button";
      del.title = `Delete ${fname}`;
      del.className = "hidden rounded p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 group-hover:inline-flex";
      del.innerHTML = '<svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        delete p.files[fname];
        p.openTabs = (p.openTabs || []).filter((t) => t !== fname);
        if (p.activeFile === fname) {
          const rest = sortedFileKeys(p.files);
          p.activeFile = rest[0] || "index.html";
          if (rest[0] && !p.openTabs.includes(rest[0])) p.openTabs.push(rest[0]);
        }
        p.updatedAt = new Date().toISOString();
        saveProjects();
        renderActiveProject(false);
      });
      right.appendChild(del);
    }

    row.appendChild(left);
    row.appendChild(right);
    li.appendChild(row);
    ideFileList.appendChild(li);
  });

  // Open IDE tabs
  const openTabs = (p.openTabs || keys).filter((t) => t in p.files);
  if (openTabs.length === 0 && keys.length > 0) openTabs.push(p.activeFile);
  p.openTabs = openTabs;

  openTabs.forEach((fname) => {
    const active = fname === p.activeFile;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "ide-tab flex shrink-0 items-center gap-2 px-3 font-mono text-[11px] " + (active ? "is-active" : "");
    tab.addEventListener("click", () => setActiveFile(fname, false));

    const dot = document.createElement("span");
    dot.className = "h-1.5 w-1.5 rounded-full bg-amber-400/85";
    const label = document.createElement("span");
    label.textContent = fname;
    tab.appendChild(dot);
    tab.appendChild(label);

    if (openTabs.length > 1) {
      const close = document.createElement("span");
      close.className = "ml-1 rounded p-0.5 opacity-55 hover:bg-white/15 hover:opacity-100";
      close.innerHTML = '<svg class="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
      close.addEventListener("click", (e) => {
        e.stopPropagation();
        p.openTabs = p.openTabs.filter((t) => t !== fname);
        if (p.activeFile === fname) p.activeFile = p.openTabs[p.openTabs.length - 1] || keys[0];
        saveProjects();
        renderIdeExplorer();
        renderActiveFileContent(false);
      });
      tab.appendChild(close);
    }

    ideTabsStrip.appendChild(tab);
  });
}


/* ========= Top-to-Bottom AI Reveal Sweep ========= */
function triggerAiRevealSweep() {
  if (revealCleanupTimer) clearTimeout(revealCleanupTimer);
  iframeRevealLayer.classList.remove("is-revealing");
  void iframeRevealLayer.offsetWidth;
  iframeRevealLayer.classList.add("is-revealing");
  revealCleanupTimer = setTimeout(() => iframeRevealLayer.classList.remove("is-revealing"), 1150);
}

previewIframe.addEventListener("load", () => {
  if (pendingReveal) {
    pendingReveal = false;
    triggerAiRevealSweep();
  }
});

/* ========= Syntax Highlighting & Interactive Line Selection ========= */
function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function highlightHtmlLine(line) {
  const tokenRe = /(<!--[\s\S]*?-->|<\/?[a-zA-Z0-9!-]+|\s[a-zA-Z_:][-a-zA-Z0-9_.:]*(?=\s*=)|\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)|\/?>)/g;
  let result = "", lastIndex = 0, match;
  while ((match = tokenRe.exec(line)) !== null) {
    result += escapeHtml(line.slice(lastIndex, match.index));
    const tok = match[0];
    if (tok.startsWith("<!--")) result += `<span class="tok-comment">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith("<")) result += `<span class="tok-tag">${escapeHtml(tok)}</span>`;
    else if (tok === ">" || tok === "/>") result += `<span class="tok-punct">${escapeHtml(tok)}</span>`;
    else if (tok.trimStart().startsWith("=")) {
      const eqIdx = tok.indexOf("=");
      result += `<span class="tok-punct">${escapeHtml(tok.slice(0, eqIdx + 1))}</span><span class="tok-str">${escapeHtml(tok.slice(eqIdx + 1))}</span>`;
    } else result += `<span class="tok-attr">${escapeHtml(tok)}</span>`;
    lastIndex = tokenRe.lastIndex;
  }
  result += escapeHtml(line.slice(lastIndex));
  return result || " ";
}

function renderCodeLines(html) {
  codeLinesArray = html ? html.split("\n") : [];
  const hasCode = codeLinesArray.length > 0;
  codeEmptyMsg.classList.toggle("hidden", hasCode);
  codeLinesEl.classList.toggle("hidden", !hasCode);
  codeLinesEl.innerHTML = "";
  codeRawEditor.value = html || "";
  if (!hasCode) return;

  const frag = document.createDocumentFragment();
  codeLinesArray.forEach((line, idx) => {
    const lineNum = idx + 1;
    const row = document.createElement("div");
    row.className = "code-row";
    row.dataset.line = String(lineNum);

    const ln = document.createElement("span");
    ln.className = "code-ln";
    ln.textContent = String(lineNum);
    ln.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (e.shiftKey && codeSelAnchor !== null) setCodeLineRange(codeSelAnchor, lineNum);
      else { isDraggingLines = true; codeSelAnchor = lineNum; setCodeLineRange(lineNum, lineNum); }
    });
    ln.addEventListener("mouseenter", () => {
      if (isDraggingLines && codeSelAnchor !== null) setCodeLineRange(codeSelAnchor, lineNum);
    });

    const text = document.createElement("span");
    text.className = "code-text";
    text.innerHTML = highlightHtmlLine(line);
    row.appendChild(ln); row.appendChild(text); frag.appendChild(row);
  });
  codeLinesEl.appendChild(frag);
  paintCodeSelection();
}

function paintCodeSelection() {
  codeLinesEl.querySelectorAll(".code-row").forEach((row) => {
    const num = Number(row.dataset.line);
    row.classList.toggle("is-selected", codeSelStart !== null && codeSelEnd !== null && num >= codeSelStart && num <= codeSelEnd);
  });
}

function setCodeLineRange(a, b) {
  const p = getActiveProject();
  codeSelStart = Math.min(a, b);
  codeSelEnd = Math.max(a, b);
  paintCodeSelection();
  const snippetLines = codeLinesArray.slice(codeSelStart - 1, codeSelEnd);
  const snippet = snippetLines.join("\n").trim();
  const label = codeSelStart === codeSelEnd
    ? `${p ? p.activeFile + ":" : ""}Line ${codeSelStart}`
    : `${p ? p.activeFile + ":" : ""}Lines ${codeSelStart}–${codeSelEnd}`;
  if (snippet) {
    selectedTarget = {
      tag: "code",
      id: "",
      label,
      selector: `${p ? p.activeFile : "index.html"} lines ${codeSelStart}-${codeSelEnd}`,
      text_preview: snippet.replace(/\s+/g, " ").slice(0, 220),
      outer_html: snippet.slice(0, 12000),
      selection_mode: "code",
      matched_summary: `${label} (${snippetLines.length} line${snippetLines.length > 1 ? "s" : ""})`,
    };
    postToIframe({ type: "clear-selection" });
    updateTargetUI();
  }
}

codeLinesEl.addEventListener("mouseup", () => {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return;
  const startRow = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest?.(".code-row");
  const endRow = sel.focusNode && (sel.focusNode.nodeType === 1 ? sel.focusNode : sel.focusNode.parentElement)?.closest?.(".code-row");
  if (startRow && endRow) setCodeLineRange(Number(startRow.dataset.line), Number(endRow.dataset.line));
});
document.addEventListener("mouseup", () => { isDraggingLines = false; });

function setCodeViewMode(nextMode) {
  codeViewMode = nextMode;
  const isRaw = nextMode === "raw";
  codeLinesContainer.classList.toggle("hidden", isRaw);
  codeRawEditor.classList.toggle("hidden", !isRaw);
  btnSaveRawCode.classList.toggle("hidden", !isRaw);
  codeModeSelectBtn.className = !isRaw ? "rounded bg-white/15 px-2 py-0.5 text-[10.5px] font-medium text-white" : "rounded px-2 py-0.5 text-[10.5px] font-medium text-slate-400 hover:text-white";
  codeModeRawBtn.className = isRaw ? "rounded bg-white/15 px-2 py-0.5 text-[10.5px] font-medium text-white" : "rounded px-2 py-0.5 text-[10.5px] font-medium text-slate-400 hover:text-white";
  if (isRaw) { codeRawEditor.value = getActiveHtml(); clearSelection(false); }
}

/* ========= Theme & Device Pickers ========= */
function renderThemeOptions() {
  themeOptions.innerHTML = "";
  THEMES.forEach((t) => {
    const active = t.id === currentTheme;
    const btn = document.createElement("button");
    btn.type = "button"; btn.setAttribute("role", "menuitem");
    btn.className = "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition " + (active ? "tool-active" : "btn-ghost-theme");
    const sw = document.createElement("span");
    sw.className = "h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15";
    sw.style.background = `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)`;
    const wrap = document.createElement("div");
    wrap.className = "min-w-0 flex-1";
    wrap.innerHTML = `<p class="text-xs font-semibold leading-tight">${t.label}</p><p class="text-[10px] leading-tight text-theme-muted">${t.desc}</p>`;
    btn.appendChild(sw); btn.appendChild(wrap);
    if (active) {
      const chk = document.createElement("span");
      chk.innerHTML = '<svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>';
      btn.appendChild(chk);
    }
    btn.addEventListener("click", () => { setTheme(t.id); closeThemePopover(); });
    themeOptions.appendChild(btn);
  });
}

function setTheme(themeId) {
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  currentTheme = theme.id;
  document.documentElement.setAttribute("data-theme", theme.id);
  try { localStorage.setItem(THEME_KEY, theme.id); } catch {}
  themeActiveSwatch.style.background = `linear-gradient(135deg, ${theme.swatch[0]} 50%, ${theme.swatch[1]} 50%)`;
  themeActiveLabel.textContent = theme.label;
  renderThemeOptions();
  postToIframe({ type: "set-accent", accent: THEME_ACCENTS[theme.id] || "#4f46e5" });
}
function closeThemePopover() { themePopover.classList.add("hidden"); btnThemeMenu.setAttribute("aria-expanded", "false"); }

function renderDeviceOptions() {
  deviceOptions.innerHTML = "";
  DEVICE_GROUPS.forEach((group) => {
    const sec = document.createElement("div");
    const h = document.createElement("p");
    h.className = "mb-1 px-1.5 text-[11px] font-medium text-theme-muted"; h.textContent = group.label;
    sec.appendChild(h);
    const list = document.createElement("div"); list.className = "space-y-0.5";
    group.items.forEach((dev) => {
      const active = activeDevice.id === dev.id;
      const btn = document.createElement("button");
      btn.type = "button"; btn.setAttribute("role", "menuitem");
      btn.className = "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition " + (active ? "tool-active font-semibold" : "btn-ghost-theme");
      const ns = document.createElement("span"); ns.className = "truncate"; ns.textContent = dev.name;
      const ds = document.createElement("span"); ds.className = "shrink-0 font-mono text-[10px] opacity-70"; ds.textContent = dev.width ? `${dev.width}×${dev.height}` : "100%";
      btn.appendChild(ns); btn.appendChild(ds);
      btn.addEventListener("click", () => { selectDevice(dev); closeDevicePopover(); });
      list.appendChild(btn);
    });
    sec.appendChild(list); deviceOptions.appendChild(sec);
  });
}

let previewResizeRaf = null;
let previewResizeObserver = null;

function resetPreviewInlineStyles() {
  const stage = iframeStage;
  const shell = iframeShell;
  const layer = iframeRevealLayer;
  const frame = previewIframe;

  [stage, shell, layer, frame].forEach((el) => {
    if (!el) return;
    el.style.position = "";
    el.style.top = "";
    el.style.left = "";
    el.style.width = "";
    el.style.height = "";
    el.style.minWidth = "";
    el.style.minHeight = "";
    el.style.maxWidth = "";
    el.style.maxHeight = "";
    el.style.margin = "";
    el.style.padding = "";
    el.style.flex = "";
    el.style.transform = "";
    el.style.transformOrigin = "";
    el.style.borderWidth = "";
    el.style.borderRadius = "";
    el.style.borderColor = "";
    el.style.boxShadow = "";
  });
}

function scheduleViewportLayout() {
  if (previewResizeRaf) cancelAnimationFrame(previewResizeRaf);
  previewResizeRaf = requestAnimationFrame(() => {
    previewResizeRaf = null;
    if (getActiveHtml() && activeTab === "preview") {
      applyViewportLayout();
    }
  });
}

function initPreviewResizeObserver() {
  if (previewResizeObserver || typeof ResizeObserver === "undefined" || !previewPane) return;
  previewResizeObserver = new ResizeObserver(() => {
    if (getActiveHtml() && activeTab === "preview" && !previewPane.classList.contains("hidden")) {
      scheduleViewportLayout();
    }
  });
  previewResizeObserver.observe(previewPane);
}

function applyViewportLayout() {
  const isFluid = !activeDevice.width;
  const isHandheld = activeDevice.kind === "phone" || activeDevice.kind === "tablet";
  const dims = isFluid
    ? { width: null, height: null }
    : (isLandscape && isHandheld
      ? { width: activeDevice.height, height: activeDevice.width }
      : { width: activeDevice.width, height: activeDevice.height });
  const p = getActiveProject();

  document.querySelectorAll(".cat-btn").forEach((btn) => {
    btn.className = btn.getAttribute("data-cat") === activeDevice.cat ? "cat-btn pill-active rounded-lg p-2 transition" : "cat-btn rounded-lg p-2 text-theme-secondary transition hover:text-theme-primary";
  });

  btnRotate.disabled = isFluid || !isHandheld;
  deviceActiveName.textContent = activeDevice.name;
  deviceActiveDims.textContent = isFluid ? "100%" : `${dims.width}×${dims.height}`;
  viewportMetaFile.textContent = p ? p.activeFile : "index.html";
  viewportMetaName.textContent = activeDevice.name + (isLandscape && isHandheld ? " (Landscape)" : "");
  viewportMetaDims.textContent = isFluid ? "100%" : `${dims.width} × ${dims.height}px`;
  if (activeDevice.width) { customWidthInput.value = dims.width; customHeightInput.value = dims.height; }

  deviceBezelTop.classList.toggle("hidden", !isHandheld); deviceBezelTop.classList.toggle("flex", isHandheld);
  deviceBezelBottom.classList.toggle("hidden", !isHandheld); deviceBezelBottom.classList.toggle("flex", isHandheld);

  // Always clear stale inline dimensions/transforms from the previous mode before applying the next mode
  resetPreviewInlineStyles();
  previewPane.setAttribute("data-preview-mode", isFluid ? "fluid" : "device");

  if (isFluid) {
    viewportMetaScale.classList.add("hidden");
    zoomLabel.textContent = "Fit";
    postToIframe({ type: "get-viewport" });
    return;
  }

  // Exact CSS viewport dimensions inside the iframe — zoom ONLY via transform: scale() on #iframe-shell
  const paneCs = window.getComputedStyle(previewPane);
  const padX = (parseFloat(paneCs.paddingLeft) || 0) + (parseFloat(paneCs.paddingRight) || 0);
  const padY = (parseFloat(paneCs.paddingTop) || 0) + (parseFloat(paneCs.paddingBottom) || 0);
  const metaEl = document.getElementById("viewport-meta");
  const metaH = (metaEl && metaEl.offsetParent !== null) ? (metaEl.offsetHeight + 12) : 0;

  // Fallback to window dimensions only if previewPane is temporarily hidden (0×0)
  const rawW = previewPane.clientWidth > 0 ? previewPane.clientWidth - padX : window.innerWidth - 24;
  const rawH = previewPane.clientHeight > 0 ? previewPane.clientHeight - padY - metaH : window.innerHeight - 180;
  const availableW = Math.max(200, rawW);
  const availableH = Math.max(240, rawH);

  const borderSide = isHandheld ? 6 : 1;
  const bezelTopH = isHandheld ? 28 : 0;
  const bezelBottomH = isHandheld ? 20 : 0;
  const contentW = dims.width;
  const contentH = dims.height;
  const totalShellVisualW = contentW + borderSide * 2;
  const totalShellVisualH = contentH + bezelTopH + bezelBottomH + borderSide * 2;

  let scale = 1;
  if (fitZoom) {
    const sx = availableW / totalShellVisualW;
    const sy = (activeDevice.kind === "desktop" || activeDevice.kind === "laptop") ? Math.min(1, sx) : availableH / totalShellVisualH;
    scale = Math.min(1, sx, sy);
  }

  // Force content-box + explicit px width/height so flex/max-width NEVER shrinks the iframe CSS width
  iframeShell.style.width = `${contentW}px`;
  iframeShell.style.height = `${contentH + bezelTopH + bezelBottomH}px`;
  iframeShell.style.maxWidth = "none";
  iframeShell.style.borderRadius = isHandheld ? (activeDevice.kind === "phone" ? "30px" : "22px") : "14px";
  iframeShell.style.borderWidth = `${borderSide}px`;
  iframeShell.style.borderColor = isHandheld ? "var(--bezel)" : "var(--border)";
  iframeShell.style.transformOrigin = "top center";
  iframeShell.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : "none";

  iframeRevealLayer.style.width = `${contentW}px`;
  iframeRevealLayer.style.height = `${contentH}px`;
  iframeRevealLayer.style.minWidth = `${contentW}px`;
  iframeRevealLayer.style.minHeight = `${contentH}px`;
  iframeRevealLayer.style.maxWidth = "none";
  iframeRevealLayer.style.maxHeight = "none";

  previewIframe.style.width = `${contentW}px`;
  previewIframe.style.height = `${contentH}px`;
  previewIframe.style.minWidth = `${contentW}px`;
  previewIframe.style.minHeight = `${contentH}px`;
  previewIframe.style.maxWidth = "none";
  previewIframe.style.maxHeight = "none";

  iframeStage.style.width = `${Math.ceil(totalShellVisualW * scale)}px`;
  iframeStage.style.height = `${Math.ceil(totalShellVisualH * scale)}px`;

  const pct = Math.round(scale * 100);
  zoomLabel.textContent = fitZoom ? `${pct}%` : "100%";
  if (scale < 0.999) {
    viewportMetaScale.textContent = `· ${pct}% zoom`;
    viewportMetaScale.classList.remove("hidden");
  } else {
    viewportMetaScale.classList.add("hidden");
  }
  postToIframe({ type: "get-viewport" });
}

function selectDevice(device) { activeDevice = device; if (device.kind !== "phone" && device.kind !== "tablet") isLandscape = false; renderDeviceOptions(); applyViewportLayout(); }
function closeDevicePopover() { devicePopover.classList.add("hidden"); btnDeviceMenu.setAttribute("aria-expanded", "false"); }

/* ========= Active Project Rendering ========= */
function renderActiveFileContent(animateReveal) {
  const p = getActiveProject();
  const html = getActiveHtml();
  const hasFiles = Boolean(p && sortedFileKeys(p.files).length > 0);
  const pageCount = p ? sortedFileKeys(p.files).length : 0;
  const assetCount = p ? (projectImages[p.id] || []).length : 0;

  btnCopy.disabled = !hasFiles;
  btnCopyCode.disabled = !hasFiles;
  btnDownloadFile.disabled = !hasFiles;
  btnDownload.disabled = !hasFiles;
  if (btnExportMenu) btnExportMenu.disabled = !hasFiles;
  downloadLabel.textContent = (pageCount > 1 || assetCount > 0) ? "Export .zip" : "Export";
  modeTextBtn.disabled = !hasFiles;
  modeElementBtn.disabled = !hasFiles;
  modeLassoBtn.disabled = !hasFiles;
  btnImages.disabled = !hasFiles;

  if (hasFiles) {
    emptyState.classList.add("hidden");
    previewWrapper.classList.remove("hidden"); previewWrapper.classList.add("flex");
    pendingReveal = Boolean(animateReveal && activeTab === "preview");
    previewIframe.srcdoc = injectInspector(html);
    if (animateReveal && activeTab === "preview") {
      setTimeout(() => { if (pendingReveal) { pendingReveal = false; triggerAiRevealSweep(); } }, 350);
    }
    applyViewportLayout();
    renderCodeLines(html);
    codeStats.textContent = `${html.split("\n").length} lines`;
  } else {
    emptyState.classList.remove("hidden");
    previewWrapper.classList.add("hidden"); previewWrapper.classList.remove("flex");
    previewIframe.srcdoc = "";
    renderCodeLines("");
    codeStats.textContent = "0 lines";
    setSelectMode("off");
  }
}

function restoreVersion(proj, item, versionNum) {
  if (!proj || !item) return;
  const restoredFiles = JSON.parse(JSON.stringify(item.files || {}));
  const restoredActive = item.activeFile && restoredFiles[item.activeFile]
    ? item.activeFile
    : (sortedFileKeys(restoredFiles)[0] || "index.html");

  const entry = {
    id: uid("ver"),
    kind: "restore",
    restoredFrom: versionNum,
    targetLabel: `from v${versionNum}`,
    prompt: `Restored from v${versionNum}${item.prompt ? ` — ${item.prompt.slice(0, 60)}` : ""}`,
    updatedFiles: sortedFileKeys(restoredFiles),
    files: restoredFiles,
    activeFile: restoredActive,
    timestamp: new Date().toISOString(),
  };
  proj.files = JSON.parse(JSON.stringify(restoredFiles));
  proj.activeFile = restoredActive;
  proj.openTabs = sortedFileKeys(restoredFiles).slice(0, 4);
  proj.history.push(entry);
  proj.activeHistoryId = entry.id;
  proj.updatedAt = new Date().toISOString();
  saveProjects();
  clearSelection(true);
  renderActiveProject(true);
  showToast(`Restored v${versionNum}`, `Saved as new version v${proj.history.length} (no history lost)`, null, null, "success");
}

function renderHistory() {
  const p = getActiveProject();
  const hist = p ? (p.history || []) : [];
  starterView.classList.toggle("hidden", hist.length > 0);
  historyList.classList.toggle("hidden", hist.length === 0);
  btnClearHistory.classList.toggle("hidden", hist.length === 0);
  btnClearHistory.classList.toggle("inline-flex", hist.length > 0);
  historyList.innerHTML = "";

  hist.forEach((item, idx) => {
    const versionNum = idx + 1;
    const isActive = item.id === p.activeHistoryId;
    const li = document.createElement("li");
    const card = document.createElement("div");
    card.className = "w-full rounded-2xl border px-3 py-2.5 text-left transition " + (isActive ? "tool-active" : "surface-2 border-theme hover:border-[var(--border-strong)]");

    const top = document.createElement("div"); top.className = "flex items-center justify-between gap-2";
    const left = document.createElement("div"); left.className = "flex min-w-0 items-center gap-1.5";
    const ver = document.createElement("span"); ver.className = "font-mono text-[10px] font-semibold opacity-70"; ver.textContent = `v${versionNum}`;
    const tagMap = {
      generate: "Created",
      edit: "Edited",
      manual: "Manual",
      "text-edit": "Text edit",
      image: "Image",
      restore: "Restored",
      regen: "Regenerated",
      targeted: item.targetLabel || "Targeted",
    };
    const tag = document.createElement("span"); tag.className = "surface-3 max-w-[140px] truncate rounded-full px-2 py-0.5 text-[10px] font-medium text-theme-secondary"; tag.textContent = tagMap[item.kind] || "Updated";
    left.appendChild(ver); left.appendChild(tag);

    const right = document.createElement("span"); right.className = "shrink-0 text-[10px] text-theme-muted"; right.textContent = isActive ? "Current" : formatTime(item.timestamp);
    top.appendChild(left); top.appendChild(right);

    const text = document.createElement("p"); text.className = "mt-1 line-clamp-2 text-[12px] leading-snug text-theme-primary"; text.textContent = item.prompt;
    card.appendChild(top); card.appendChild(text);

    if (item.updatedFiles && item.updatedFiles.length > 0) {
      const fRow = document.createElement("div");
      fRow.className = "mt-1.5 flex flex-wrap gap-1";
      item.updatedFiles.slice(0, 4).forEach((fn) => {
        const chip = document.createElement("span");
        chip.className = "rounded bg-black/5 px-1.5 py-0.5 font-mono text-[9.5px] text-theme-muted dark:bg-white/10";
        chip.textContent = fn;
        fRow.appendChild(chip);
      });
      if (item.updatedFiles.length > 4) {
        const more = document.createElement("span");
        more.className = "font-mono text-[9.5px] text-theme-muted";
        more.textContent = `+${item.updatedFiles.length - 4}`;
        fRow.appendChild(more);
      }
      card.appendChild(fRow);
    }

    const footerRow = document.createElement("div");
    footerRow.className = "mt-2 flex items-center justify-end gap-1.5";
    if (!isActive) {
      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "badge-accent inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[10.5px] font-semibold transition hover:opacity-90";
      restoreBtn.textContent = `Restore v${versionNum}`;
      restoreBtn.title = `Creates a new version copied from v${versionNum}`;
      restoreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        restoreVersion(p, item, versionNum);
      });
      footerRow.appendChild(restoreBtn);
    } else if (sortedFileKeys(p.files).length > 0) {
      const viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "badge-accent inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold lg:hidden";
      viewBtn.textContent = "Open preview →";
      viewBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setMobilePane("preview");
      });
      footerRow.appendChild(viewBtn);
    }
    if (footerRow.children.length > 0) card.appendChild(footerRow);

    li.appendChild(card);
    historyList.appendChild(li);
  });

  if (historyList.lastElementChild) historyList.lastElementChild.scrollIntoView({ block: "nearest" });
}

function renderActiveProject(animateReveal) {
  syncHeaderBreadcrumb();
  renderProjectsRail();
  renderPreviewPagesBar();
  renderIdeExplorer();
  renderActiveFileContent(animateReveal);
  renderHistory();
  syncComposerState();
}

/* ========= Direct Text Editing (No AI Call, Clean HTML) ========= */
function serializeDocWithDoctype(doc) {
  const dt = doc.doctype ? `<!DOCTYPE ${doc.doctype.name}>\n` : "<!DOCTYPE html>\n";
  return dt + doc.documentElement.outerHTML;
}

function stripAnyWeBloomArtifacts(doc) {
  doc.querySelectorAll('[data-webloom-ui="true"], #webloom-inspector-style, #webloom-inspector-script').forEach((n) => n.remove());
  doc.querySelectorAll("[data-wb-text-edit]").forEach((span) => {
    if (span.parentNode) span.parentNode.replaceChild(doc.createTextNode(span.textContent || ""), span);
  });
  doc.querySelectorAll('[data-wb-editing], [contenteditable="plaintext-only"]').forEach((n) => {
    n.removeAttribute("data-wb-editing");
    n.removeAttribute("contenteditable");
  });
}

function normalizeTextContent(str) {
  return String(str || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function collectEditableTextNodesInDoc(doc, root) {
  const out = [];
  if (!root || !doc || !doc.createTreeWalker) return out;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const pt = (parent.tagName || "").toUpperCase();
      if (pt === "SCRIPT" || pt === "STYLE" || pt === "NOSCRIPT" || pt === "SVG") return NodeFilter.FILTER_REJECT;
      if (parent.closest && parent.closest("svg")) return NodeFilter.FILTER_REJECT;
      return normalizeTextContent(node.nodeValue).length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  let cur;
  while ((cur = walker.nextNode())) out.push(cur);
  return out;
}

function applyPreserveBoundarySpace(origRaw, nextRaw) {
  const lead = /^\s+/.exec(origRaw || "");
  const trail = /\s+$/.exec(origRaw || "");
  let out = String(nextRaw || "").replace(/\u00a0/g, " ");
  if (lead && !/^\s/.test(out) && out.length > 0) out = lead[0] + out;
  if (trail && !/\s$/.test(out) && out.length > 0) out = out + trail[0];
  return out;
}

function applyDirectTextEdit(payload) {
  const p = getActiveProject();
  if (!p || !payload) return;
  const rawHtml = p.files[p.activeFile];
  if (!rawHtml) return;
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const candidates = Array.from(doc.querySelectorAll(payload.tag || "*"));
  const origNorm = normalizeTextContent(payload.original_text || "");
  let targetEl = null;

  if (typeof payload.tag_index === "number" && candidates[payload.tag_index]) {
    const cand = candidates[payload.tag_index];
    const candText = normalizeTextContent(cand.textContent);
    if (!origNorm || candText === origNorm) targetEl = cand;
  }
  if (!targetEl && origNorm) {
    targetEl = candidates.find((el) => normalizeTextContent(el.textContent) === origNorm) || null;
  }
  if (!targetEl) {
    showToast("Couldn't match text", "Try editing that text in Inspect & Code instead.", null, null, "danger");
    return;
  }

  let appliedCount = 0;
  let origSummary = origNorm;
  let newSummary = normalizeTextContent(payload.new_text || "");
  const nodeEdits = Array.isArray(payload.node_edits) ? payload.node_edits : [];

  if (nodeEdits.length > 0) {
    const textNodes = collectEditableTextNodesInDoc(doc, targetEl);
    for (const edit of nodeEdits) {
      const origNodeNorm = normalizeTextContent(edit.original_node_text || "");
      let node = null;
      if (typeof edit.node_index === "number" && textNodes[edit.node_index]) {
        const candNode = textNodes[edit.node_index];
        if (!origNodeNorm || normalizeTextContent(candNode.nodeValue) === origNodeNorm) node = candNode;
      }
      if (!node && origNodeNorm) {
        node = textNodes.find((n) => normalizeTextContent(n.nodeValue) === origNodeNorm) || null;
      }
      if (!node) continue;
      const prevRaw = node.nodeValue || "";
      const nextVal = applyPreserveBoundarySpace(prevRaw, edit.new_node_text);
      node.nodeValue = nextVal;
      origSummary = normalizeTextContent(prevRaw);
      newSummary = normalizeTextContent(nextVal);
      appliedCount += 1;
    }
    if (appliedCount === 0) {
      showToast("Couldn't match text node", "Child elements were kept safe. Edit this part in Inspect & Code instead.", null, null, "danger");
      return;
    }
  } else if (targetEl.children.length === 0) {
    const textNodes = collectEditableTextNodesInDoc(doc, targetEl);
    if (textNodes.length === 1) {
      const prevRaw = textNodes[0].nodeValue || "";
      textNodes[0].nodeValue = applyPreserveBoundarySpace(prevRaw, payload.new_text);
    } else {
      targetEl.textContent = payload.new_text;
    }
    appliedCount = 1;
  } else {
    showToast("Couldn't safely edit text", "This element contains child tags or icons. Please click directly on the text to edit it.", null, null, "danger");
    return;
  }

  stripAnyWeBloomArtifacts(doc);
  const updatedHtml = serializeDocWithDoctype(doc);
  p.files[p.activeFile] = updatedHtml;

  const entry = {
    id: uid("ver"),
    kind: "text-edit",
    targetLabel: `<${payload.tag}>`,
    originalText: origSummary.slice(0, 140),
    newText: newSummary.slice(0, 140),
    prompt: `Changed text: "${String(newSummary || payload.new_text).slice(0, 64)}"`,
    updatedFiles: [p.activeFile],
    files: JSON.parse(JSON.stringify(p.files)),
    activeFile: p.activeFile,
    timestamp: new Date().toISOString(),
  };
  p.history.push(entry);
  p.activeHistoryId = entry.id;
  p.updatedAt = new Date().toISOString();
  saveProjects();
  renderCodeLines(updatedHtml);
  codeStats.textContent = `${updatedHtml.split("\n").length} lines`;
  renderHistory();
  renderProjectsRail();
  showToast("Text updated", `Saved to ${p.activeFile} as v${p.history.length}`, null, null, "success");
}

/* ========= Logo & Photo Upload (Compressed, IndexedDB, Relative Zip Paths) ========= */
function showImagesError(msg) {
  if (!msg) { imagesModalError.classList.add("hidden"); imagesModalError.textContent = ""; return; }
  imagesModalError.textContent = msg;
  imagesModalError.classList.remove("hidden");
}

function slugifyAssetName(filename) {
  const dot = filename.lastIndexOf(".");
  const base = (dot > 0 ? filename.slice(0, dot) : filename)
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "image";
  return base;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function compressImageFile(file, isLogo) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Please upload a PNG, JPG, or WebP image.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image is too large (${formatBytes(file.size)}). Max allowed size is 10 MB.`);
  }

  const bitmap = await createImageBitmap(file);
  const maxDim = isLogo ? 512 : 1600;
  let { width, height } = bitmap;
  const needsResize = width > maxDim || height > maxDim;
  if (needsResize) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  // Preserve PNG transparency for logos; convert large photos to WebP for compact storage
  const outType = (file.type === "image/png" && isLogo) ? "image/png" : (needsResize || file.size > 400 * 1024 ? "image/webp" : file.type);
  const quality = outType === "image/png" ? undefined : 0.82;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close && bitmap.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, quality));
  const finalBlob = blob && blob.size < file.size ? blob : (needsResize && blob ? blob : file);
  const finalType = finalBlob.type || file.type;
  const ext = finalType === "image/png" ? "png" : (finalType === "image/webp" ? "webp" : "jpg");
  return { blob: finalBlob, mimeType: finalType, ext, width, height };
}

async function saveUploadedImageAsset(file, isLogo) {
  const p = getActiveProject();
  if (!p) return null;
  const compressed = await compressImageFile(file, isLogo);
  const id = uid("img");
  const relPath = `assets/${slugifyAssetName(file.name)}-${id.slice(-5)}.${compressed.ext}`;
  const record = {
    id,
    projectId: p.id,
    path: relPath,
    name: file.name,
    mimeType: compressed.mimeType,
    blob: compressed.blob,
    size: compressed.blob.size,
    width: compressed.width,
    height: compressed.height,
    createdAt: new Date().toISOString(),
  };
  const saved = await dbPutImage(record);
  if (!saved) {
    throw new Error("Couldn't save image in browser storage.");
  }
  if (!projectImages[p.id]) projectImages[p.id] = [];
  projectImages[p.id].push(record);
  imageDataUrlCache[id] = await blobToDataUrl(compressed.blob);
  return record;
}

function applyImageReplacement(imgIndex, assetRecord) {
  const p = getActiveProject();
  if (!p || !assetRecord) return;
  const rawHtml = p.files[p.activeFile];
  if (!rawHtml) return;
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");
  const imgs = Array.from(doc.querySelectorAll("img"));
  const target = imgs[imgIndex];
  if (!target) {
    showImagesError("Couldn't find that image slot on the active page.");
    return;
  }
  target.setAttribute("src", assetRecord.path);
  target.removeAttribute("srcset");
  stripAnyWeBloomArtifacts(doc);
  const updatedHtml = serializeDocWithDoctype(doc);
  p.files[p.activeFile] = updatedHtml;

  const entry = {
    id: uid("ver"),
    kind: "image",
    targetLabel: assetRecord.path,
    prompt: `Replaced image with ${assetRecord.name}`,
    updatedFiles: [p.activeFile],
    files: JSON.parse(JSON.stringify(p.files)),
    activeFile: p.activeFile,
    timestamp: new Date().toISOString(),
  };
  p.history.push(entry);
  p.activeHistoryId = entry.id;
  p.updatedAt = new Date().toISOString();
  saveProjects();
  renderActiveProject(false);
  renderImagesModal();
  showToast("Image replaced", `Using ${assetRecord.path} (saved locally)`, null, null, "success");
}

function renderImagesModal() {
  showImagesError("");
  const p = getActiveProject();
  const rawHtml = p ? (p.files[p.activeFile] || "") : "";
  const doc = rawHtml ? new DOMParser().parseFromString(rawHtml, "text/html") : null;
  const imgs = doc ? Array.from(doc.querySelectorAll("img")) : [];

  pageImagesList.innerHTML = "";
  pageImagesEmpty.classList.toggle("hidden", imgs.length > 0);

  imgs.forEach((img, idx) => {
    const rawSrc = img.getAttribute("src") || "";
    const alt = img.getAttribute("alt") || `Image ${idx + 1}`;
    const isLogo = /logo|brand|icon|avatar/i.test(`${alt} ${img.className} ${rawSrc}`) || Boolean(img.closest("header, nav"));
    const matchedAsset = (p && (projectImages[p.id] || []).find((a) => a.path === rawSrc || `./${a.path}` === rawSrc));
    const previewSrc = matchedAsset ? (imageDataUrlCache[matchedAsset.id] || "") : rawSrc;

    const li = document.createElement("li");
    li.className = "surface-2 border-theme flex items-center gap-3 rounded-2xl border p-2.5";

    const thumb = document.createElement("img");
    thumb.src = previewSrc || "";
    thumb.alt = alt;
    thumb.className = "h-12 w-12 shrink-0 rounded-xl border border-theme bg-white object-cover";
    thumb.onerror = () => { thumb.style.opacity = "0.25"; };

    const meta = document.createElement("div");
    meta.className = "min-w-0 flex-1";
    const top = document.createElement("div");
    top.className = "flex items-center gap-1.5";
    const badge = document.createElement("span");
    badge.className = "badge-accent rounded px-1.5 py-0.5 text-[9.5px] font-semibold";
    badge.textContent = isLogo ? "Logo" : "Photo";
    const title = document.createElement("p");
    title.className = "truncate text-xs font-semibold text-theme-primary";
    title.textContent = alt;
    top.appendChild(badge); top.appendChild(title);
    const srcLine = document.createElement("p");
    srcLine.className = "mt-0.5 truncate font-mono text-[10px] text-theme-muted";
    srcLine.textContent = rawSrc || "(no src)";
    meta.appendChild(top); meta.appendChild(srcLine);

    const repBtn = document.createElement("button");
    repBtn.type = "button";
    repBtn.className = "btn-outline-theme shrink-0 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition";
    repBtn.textContent = "Replace";
    repBtn.addEventListener("click", () => {
      replacingImgIndex = idx;
      inputReplaceImage.value = "";
      inputReplaceImage.click();
    });

    li.appendChild(thumb); li.appendChild(meta); li.appendChild(repBtn);
    pageImagesList.appendChild(li);
  });

  const assets = p ? (projectImages[p.id] || []) : [];
  projectAssetsList.innerHTML = "";
  projectAssetsEmpty.classList.toggle("hidden", assets.length > 0);
  assets.forEach((asset) => {
    const li = document.createElement("li");
    li.className = "surface-2 border-theme overflow-hidden rounded-xl border";
    const im = document.createElement("img");
    im.src = imageDataUrlCache[asset.id] || "";
    im.alt = asset.name;
    im.className = "h-20 w-full bg-white object-cover";
    const cap = document.createElement("div");
    cap.className = "flex items-center justify-between gap-1 px-2 py-1.5";
    const nm = document.createElement("span");
    nm.className = "truncate font-mono text-[9.5px] text-theme-secondary";
    nm.title = `${asset.path} (${formatBytes(asset.size)})`;
    nm.textContent = formatBytes(asset.size);
    const del = document.createElement("button");
    del.type = "button";
    del.className = "rounded p-0.5 text-theme-muted hover:text-rose-500";
    del.title = "Delete from library";
    del.innerHTML = '<svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    del.addEventListener("click", async () => {
      await dbDeleteImage(asset.id);
      projectImages[p.id] = (projectImages[p.id] || []).filter((x) => x.id !== asset.id);
      delete imageDataUrlCache[asset.id];
      renderImagesModal();
      renderActiveFileContent(false);
    });
    cap.appendChild(nm); cap.appendChild(del);
    li.appendChild(im); li.appendChild(cap);
    projectAssetsList.appendChild(li);
  });
}

let lastModalTrigger = null;

function getFocusableInModal(modalEl) {
  if (!modalEl) return [];
  return Array.from(
    modalEl.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

function getActiveOpenModal() {
  if (!resetConfirmModal.classList.contains("hidden")) return resetConfirmModal;
  if (!quickReplaceModal.classList.contains("hidden")) return quickReplaceModal;
  if (!imagesModal.classList.contains("hidden")) return imagesModal;
  return null;
}

function captureModalTrigger() {
  if (document.activeElement && document.activeElement !== document.body) {
    lastModalTrigger = document.activeElement;
  }
}

function restoreModalFocus() {
  const trigger = lastModalTrigger;
  lastModalTrigger = null;
  if (trigger && typeof trigger.focus === "function" && trigger.isConnected) {
    requestAnimationFrame(() => trigger.focus());
  }
}

function openImagesModal() {
  captureModalTrigger();
  imagesModal.classList.remove("hidden");
  imagesModal.classList.add("flex");
  renderImagesModal();
  if (btnCloseImages) btnCloseImages.focus();
}
function closeImagesModal() {
  const wasOpen = !imagesModal.classList.contains("hidden");
  imagesModal.classList.add("hidden");
  imagesModal.classList.remove("flex");
  if (wasOpen) restoreModalFocus();
}

/* ========= First-Time Onboarding Tip ========= */
function showTip(show) {
  firstTimeTip.classList.toggle("hidden", !show);
}
function dismissTip() {
  showTip(false);
  try { localStorage.setItem(TIP_SEEN_KEY, "1"); } catch {}
}
function maybeShowFirstTimeTip() {
  try {
    if (!localStorage.getItem(TIP_SEEN_KEY)) {
      showTip(true);
    }
  } catch {}
}

/* ========= Composer & Selection Sync ========= */
function setSelectMode(mode) {
  const hasHtml = Boolean(getActiveHtml());
  if (!hasHtml && mode !== "off") return;
  selectMode = mode;
  const map = { off: modeOffBtn, text: modeTextBtn, element: modeElementBtn, lasso: modeLassoBtn };
  Object.entries(map).forEach(([k, btn]) => {
    btn.className = k === mode
      ? (k === "off" ? "pill-active inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition" : "tool-active inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition")
      : "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-theme-secondary transition hover:text-theme-primary disabled:cursor-not-allowed disabled:opacity-40";
  });
  const showHint = mode !== "off" && !selectedTarget && activeTab === "preview" && hasHtml;
  selectModeBanner.classList.toggle("hidden", !showHint); selectModeBanner.classList.toggle("flex", showHint);
  const hintMap = {
    text: "Click any text to edit directly (no AI call) · Enter or click outside to save",
    lasso: "Draw freely around any area · Esc to exit",
    element: "Click one element to edit with AI · Esc to exit",
  };
  selectModeHintText.textContent = hintMap[mode] || "";
  postToIframe({ type: "set-mode", mode });
}

function syncComposerState() {
  const p = getActiveProject();
  const hasFiles = Boolean(p && sortedFileKeys(p.files).length > 0);
  const pageCount = p ? sortedFileKeys(p.files).length : 0;
  const hasTarget = Boolean(selectedTarget) && hasFiles;

  sidebarHeading.textContent = p ? p.name : "New Project";

  if (!hasFiles) {
    sidebarSubheading.textContent = "Empty project · click to switch";
    composerInput.placeholder = "Describe the page you'd like to build...";
    sendLabel.textContent = isBusy ? "Queue" : "Create";
    composerHint.textContent = "⏎ Send";
    btnRegenerate.classList.add("hidden"); btnRegenerate.classList.remove("inline-flex");
  } else {
    sidebarSubheading.textContent = hasTarget
      ? `Targeting ${selectedTarget.label || p.activeFile}`
      : `${p.activeFile} · ${pageCount} page${pageCount > 1 ? "s" : ""}`;
    composerInput.placeholder = isBusy
      ? "Type your next prompt to queue..."
      : (hasTarget ? `How should we update ${selectedTarget.label}?` : "Ask for any change or new section...");
    sendLabel.textContent = isBusy ? "Queue" : "Send";
    composerHint.textContent = "⏎ Send · ⇧⏎ Line";
    btnRegenerate.classList.remove("hidden"); btnRegenerate.classList.add("inline-flex");
  }
  btnSend.disabled = false;
  btnFloatApply.disabled = false;
  btnRegenerate.disabled = false;
  suggestionsGlobal.classList.toggle("hidden", !hasFiles || hasTarget);
  suggestionsGlobal.classList.toggle("flex", hasFiles && !hasTarget);
  suggestionsTarget.classList.toggle("hidden", !hasTarget);
  suggestionsTarget.classList.toggle("flex", hasTarget);
}

function updateTargetUI() {
  const hasTarget = Boolean(selectedTarget);
  composerTargetChip.classList.toggle("hidden", !hasTarget);
  composerTargetChip.classList.toggle("flex", hasTarget);
  if (hasTarget) {
    const kind = { lasso: "Lassoed", code: "Code", element: "Picked" }[selectedTarget.selection_mode] || "Selected";
    chipModeLabel.textContent = kind; chipTargetLabel.textContent = selectedTarget.label || "selection";
    floatTargetKind.textContent = kind; floatTargetLabel.textContent = selectedTarget.label || "selection";
    floatEditInput.placeholder = `Change only ${selectedTarget.label || "this part"}...`;
    const isPickedImg = selectedTarget.tag === "img" && typeof selectedTarget.img_index === "number" && selectedTarget.img_index >= 0;
    btnFloatReplaceImg.classList.toggle("hidden", !isPickedImg);
    btnFloatReplaceImg.classList.toggle("inline-flex", isPickedImg);
    selectModeBanner.classList.add("hidden"); selectModeBanner.classList.remove("flex");
    const showFloat = Boolean(getActiveHtml()) && !(activeTab === "code" && codeViewMode === "raw");
    floatingEditBar.classList.toggle("hidden", !showFloat); floatingEditBar.classList.toggle("flex", showFloat);
  } else {
    floatingEditBar.classList.add("hidden"); floatingEditBar.classList.remove("flex");
    const showHint = selectMode !== "off" && activeTab === "preview" && Boolean(getActiveHtml());
    selectModeBanner.classList.toggle("hidden", !showHint); selectModeBanner.classList.toggle("flex", showHint);
  }
  syncComposerState();
}

function clearSelection(notifyIframe) {
  selectedTarget = null; floatEditInput.value = ""; codeSelStart = null; codeSelEnd = null; codeSelAnchor = null;
  paintCodeSelection(); updateTargetUI();
  if (notifyIframe) postToIframe({ type: "clear-selection" });
}

function showToast(title, subtitle, actionLabel, onAction, tone = "info") {
  const el = document.createElement("div");
  el.className = "glass-bar pop-in pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs shadow-lg";
  const dot = document.createElement("span");
  dot.className = "h-2 w-2 shrink-0 rounded-full";
  dot.style.backgroundColor = tone === "success" ? "#10b981" : (tone === "danger" ? "#ef4444" : "var(--accent)");
  el.appendChild(dot);

  const textWrap = document.createElement("div");
  textWrap.className = "min-w-0 flex-1";
  const t = document.createElement("p");
  t.className = "truncate font-semibold text-theme-primary";
  t.textContent = title;
  textWrap.appendChild(t);
  if (subtitle) {
    const s = document.createElement("p");
    s.className = "truncate text-[11px] text-theme-muted";
    s.textContent = subtitle;
    textWrap.appendChild(s);
  }
  el.appendChild(textWrap);

  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "badge-accent shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[10.5px] font-semibold transition hover:opacity-90";
    btn.textContent = actionLabel;
    btn.addEventListener("click", () => { onAction(); el.remove(); });
    el.appendChild(btn);
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "shrink-0 rounded p-0.5 text-theme-muted hover:text-theme-primary";
  close.innerHTML = '<svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  close.addEventListener("click", () => el.remove());
  el.appendChild(close);

  toastStack.appendChild(el);
  setTimeout(() => { if (el.isConnected) el.remove(); }, actionLabel ? 6500 : 4200);
}

function renderQueue() {
  const hasQ = taskQueue.length > 0;
  queuePanel.classList.toggle("hidden", !hasQ);
  queueCountLabel.textContent = `Queued (${taskQueue.length})`;
  queueList.innerHTML = "";
  taskQueue.forEach((item, idx) => {
    const proj = projects.find((x) => x.id === item.projectId);
    const li = document.createElement("li");
    li.className = "surface-2 border-theme flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]";
    const left = document.createElement("div");
    left.className = "min-w-0 flex-1";
    const txt = document.createElement("p");
    txt.className = "truncate font-medium text-theme-primary";
    txt.textContent = `${idx + 1}. ${item.prompt}`;
    const meta = document.createElement("p");
    meta.className = "truncate text-[10px] text-theme-muted";
    meta.textContent = proj ? proj.name : "Project";
    left.appendChild(txt);
    left.appendChild(meta);
    const rm = document.createElement("button");
    rm.type = "button";
    rm.title = "Remove from queue";
    rm.className = "shrink-0 rounded p-0.5 text-theme-muted hover:bg-rose-500/15 hover:text-rose-500";
    rm.innerHTML = '<svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    rm.addEventListener("click", () => {
      taskQueue = taskQueue.filter((q) => q.id !== item.id);
      renderQueue();
      renderProjectsRail();
    });
    li.appendChild(left);
    li.appendChild(rm);
    queueList.appendChild(li);
  });
}

function setBusy(busy, kind, taskProjectId) {
  isBusy = busy;
  const projObj = projects.find((x) => x.id === taskProjectId);
  const projName = projObj ? projObj.name : "project";
  const isCurrent = taskProjectId === activeProjectId;

  // Keep composer ENABLED so user can type and queue next prompt anytime!
  btnSend.disabled = false;
  btnFloatApply.disabled = false;
  btnRegenerate.disabled = false;
  btnStopTask.classList.toggle("hidden", !busy);
  btnStopTask.classList.toggle("inline-flex", busy);
  sendSpinner.classList.add("hidden");
  sendArrow.classList.remove("hidden");
  toolbarProgress.classList.toggle("is-active", busy);
  codeProgress.classList.toggle("is-active", busy);
  workingPill.classList.toggle("hidden", !busy);
  workingPill.classList.toggle("flex", busy);
  thinkingBubble.classList.toggle("hidden", !(busy && isCurrent));
  thinkingBubble.classList.toggle("flex", Boolean(busy && isCurrent));

  if (busy) {
    const msg = {
      generate: isCurrent ? "Generating page..." : `Generating ${projName}...`,
      regen: isCurrent ? "Regenerating page..." : `Regenerating ${projName}...`,
      targeted: isCurrent ? "Updating selection..." : `Updating ${projName}...`,
      edit: isCurrent ? "Applying changes..." : `Updating ${projName}...`,
    }[kind] || "Working in background...";
    workingPillText.textContent = msg;
    thinkingBubbleTitle.textContent = msg;
    elapsedStart = activeTask ? activeTask.startedAt : Date.now();
    const tick = () => {
      const s = Math.floor((Date.now() - elapsedStart) / 1000);
      workingPillTime.textContent = `${s}s`;
      thinkingTimer.textContent = `${s}s`;
    };
    tick();
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = setInterval(tick, 500);
  } else {
    if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
  }
  syncComposerState();
  renderProjectsRail();
}

/* ========= Real Multi-Stage Progress Indicator ========= */
const STAGE_ORDER = ["prepare", "server", "generate", "validate", "save"];
function setProgressStage(activeStage, customLabels) {
  if (!progressStepsEl) return;
  const activeIdx = STAGE_ORDER.indexOf(activeStage);
  progressStepsEl.querySelectorAll("li[data-step]").forEach((li) => {
    const step = li.getAttribute("data-step");
    const idx = STAGE_ORDER.indexOf(step);
    const dot = li.querySelector(".step-dot");
    const label = li.querySelector(".step-label");
    if (customLabels && customLabels[step] && label) label.textContent = customLabels[step];
    if (idx < activeIdx) {
      li.className = "flex items-center gap-1.5 text-emerald-500 font-medium";
      if (dot) dot.className = "step-dot h-1.5 w-1.5 rounded-full bg-emerald-500";
    } else if (idx === activeIdx) {
      li.className = "flex items-center gap-1.5 text-theme-primary font-semibold";
      if (dot) dot.className = "step-dot pulse-dot h-1.5 w-1.5 rounded-full bg-[var(--accent)]";
    } else {
      li.className = "flex items-center gap-1.5 text-theme-muted opacity-65";
      if (dot) dot.className = "step-dot h-1.5 w-1.5 rounded-full bg-current opacity-40";
    }
  });
}

function validateHtmlClient(html) {
  const text = String(html || "").trim();
  if (text.length < 40) return false;
  const low = text.toLowerCase();
  const hasOpen = low.includes("<html") || low.includes("<body");
  const hasClose = low.includes("</html>") || low.includes("</body>");
  if (!hasOpen || !hasClose) return false;
  if (low.includes("<html") && !low.includes("</html>")) return false;
  if (low.includes("<body") && !low.includes("</body>")) return false;
  if (/===\s*(?:file:|end_file)/i.test(low)) return false;

  // Reject unclosed HTML comments
  const lastCommentOpen = text.lastIndexOf("<!--");
  if (lastCommentOpen !== -1 && text.indexOf("-->", lastCommentOpen) === -1) return false;

  // Reject unclosed <script> or <style> tags
  const scriptOpens = (text.match(/<script(?:\s[^>]*)?>/gi) || []).length;
  const scriptCloses = (text.match(/<\/script\s*>/gi) || []).length;
  if (scriptOpens !== scriptCloses) return false;
  const styleOpens = (text.match(/<style(?:\s[^>]*)?>/gi) || []).length;
  const styleCloses = (text.match(/<\/style\s*>/gi) || []).length;
  if (styleOpens !== styleCloses) return false;

  // Reject empty body
  const bodyMatch = text.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch && !bodyMatch[1].trim()) return false;

  return true;
}

function stopActiveTask() {
  if (!activeTask) return;
  activeTask.cancelled = true;
  activeTask.stoppedByUser = true;
  if (activeTask.timeoutId) { clearTimeout(activeTask.timeoutId); activeTask.timeoutId = null; }
  if (activeTask.wakeupTimer) { clearTimeout(activeTask.wakeupTimer); activeTask.wakeupTimer = null; }
  if (activeTask.controller) activeTask.controller.abort();
}

function showError(titleOrMsg, detail, retryable, retryContext) {
  const hasDetail = typeof detail === "string" && detail.trim().length > 0;
  errorTitle.textContent = hasDetail ? titleOrMsg : "Couldn't finish that";
  errorMessage.textContent = hasDetail ? detail : String(titleOrMsg || "Please try again in a moment.");
  if (retryContext) errorRetryTask = retryContext;
  const showRetry = Boolean(retryable && errorRetryTask);
  errorActions.classList.toggle("hidden", !showRetry);
  errorActions.classList.toggle("flex", showRetry);
  errorBanner.classList.remove("hidden");
  errorBanner.classList.add("flex");
}
function clearError() {
  errorBanner.classList.add("hidden");
  errorBanner.classList.remove("flex");
  errorActions.classList.add("hidden");
  errorActions.classList.remove("flex");
  errorMessage.textContent = "";
}
function getCsrfToken() {
  const input = document.querySelector("#csrf-form input[name='csrfmiddlewaretoken']");
  if (input && input.value) return input.value;
  const m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

/* ========= Prompt Box Image Attachments (Attach, Paste, Drag & Drop) ========= */
function renderPromptAttachments() {
  const hasAny = promptAttachments.length > 0;
  composerAttachments.classList.toggle("hidden", !hasAny);
  composerAttachments.classList.toggle("flex", hasAny);
  composerAttachments.innerHTML = "";
  promptAttachments.forEach((att) => {
    const chip = document.createElement("div");
    chip.className = "surface-2 border-theme relative flex shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-2";

    const img = document.createElement("img");
    img.src = att.dataUrl || "";
    img.alt = att.name;
    img.className = "border-theme h-9 w-9 shrink-0 rounded-lg border bg-white object-cover";

    const meta = document.createElement("div");
    meta.className = "min-w-0 max-w-[116px]";
    const name = document.createElement("p");
    name.className = "truncate text-[11px] font-medium text-theme-primary";
    name.textContent = att.name;

    const row = document.createElement("div");
    row.className = "mt-0.5 flex items-center gap-1.5";
    const roleBtn = document.createElement("button");
    roleBtn.type = "button";
    roleBtn.title = "Click to toggle Logo / Photo";
    roleBtn.className = "badge-accent rounded px-1.5 py-0 text-[9.5px] font-semibold transition hover:opacity-85";
    roleBtn.textContent = att.role === "logo" ? "Logo" : "Photo";
    roleBtn.addEventListener("click", () => {
      att.role = att.role === "logo" ? "photo" : "logo";
      renderPromptAttachments();
    });
    const sz = document.createElement("span");
    sz.className = "font-mono text-[9.5px] text-theme-muted";
    sz.textContent = formatBytes(att.size);
    row.appendChild(roleBtn); row.appendChild(sz);
    meta.appendChild(name); meta.appendChild(row);

    const rm = document.createElement("button");
    rm.type = "button";
    rm.title = "Remove attached image";
    rm.className = "ml-0.5 rounded-md p-0.5 text-theme-muted transition hover:bg-rose-500/15 hover:text-rose-500";
    rm.innerHTML = '<svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    rm.addEventListener("click", () => {
      promptAttachments = promptAttachments.filter((x) => x.id !== att.id);
      renderPromptAttachments();
    });

    chip.appendChild(img); chip.appendChild(meta); chip.appendChild(rm);
    composerAttachments.appendChild(chip);
  });
}

async function addPromptImageFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  for (const file of files) {
    if (promptAttachments.length >= 6) {
      showToast("Limit reached", "You can attach up to 6 images per prompt.", null, null, "info");
      break;
    }
    try {
      const isLogo = /logo|icon|brand|emblem|badge/i.test(file.name);
      const rec = await saveUploadedImageAsset(file, isLogo);
      if (!rec) continue;
      promptAttachments.push({
        id: rec.id,
        path: rec.path,
        name: rec.name,
        role: isLogo ? "logo" : "photo",
        size: rec.size,
        width: rec.width,
        height: rec.height,
        dataUrl: imageDataUrlCache[rec.id] || "",
      });
      renderPromptAttachments();
      renderActiveFileContent(false);
    } catch (err) {
      showError("Couldn't attach image", err && err.message ? err.message : "Please upload a PNG, JPG, or WebP under 10 MB.", false);
    }
  }
}

/* ========= Quick Replace Image Modal (Direct click on preview <img>) ========= */
function showQrError(msg) {
  if (!msg) { qrError.classList.add("hidden"); qrError.textContent = ""; return; }
  qrError.textContent = msg;
  qrError.classList.remove("hidden");
}

function openQuickReplaceModal(payload) {
  const p = getActiveProject();
  if (!p || !payload || typeof payload.img_index !== "number") return;
  quickReplaceTarget = payload;
  showQrError("");
  const isLogo = Boolean(payload.is_logo);
  qrRoleBadge.textContent = isLogo ? "Logo" : "Photo";
  qrTitle.textContent = payload.alt ? `Replace "${payload.alt.slice(0, 32)}"` : (isLogo ? "Replace logo" : "Replace image");
  const matchedAsset = (projectImages[p.id] || []).find((a) => a.path === payload.src || `./${a.path}` === payload.src);
  qrCurrentPreview.src = matchedAsset ? (imageDataUrlCache[matchedAsset.id] || "") : (payload.src || "");
  qrCurrentSrc.textContent = payload.src || "(no source)";

  const assets = projectImages[p.id] || [];
  qrLibrarySection.classList.toggle("hidden", assets.length === 0);
  qrLibraryGrid.innerHTML = "";
  assets.forEach((asset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = `Use ${asset.name}`;
    btn.className = "surface-2 border-theme group relative overflow-hidden rounded-xl border transition hover:border-[var(--accent)]";
    const im = document.createElement("img");
    im.src = imageDataUrlCache[asset.id] || "";
    im.alt = asset.name;
    im.className = "h-16 w-full bg-white object-cover";
    const cap = document.createElement("span");
    cap.className = "block truncate px-1.5 py-1 text-[9.5px] font-medium text-theme-secondary";
    cap.textContent = asset.name;
    btn.appendChild(im); btn.appendChild(cap);
    btn.addEventListener("click", () => {
      applyImageReplacement(quickReplaceTarget.img_index, asset);
      closeQuickReplaceModal();
    });
    qrLibraryGrid.appendChild(btn);
  });

  captureModalTrigger();
  quickReplaceModal.classList.remove("hidden");
  quickReplaceModal.classList.add("flex");
  if (btnCloseQr) btnCloseQr.focus();
}

function closeQuickReplaceModal() {
  const wasOpen = !quickReplaceModal.classList.contains("hidden");
  quickReplaceModal.classList.add("hidden");
  quickReplaceModal.classList.remove("flex");
  quickReplaceTarget = null;
  if (wasOpen) restoreModalFocus();
}

async function handleQuickReplaceFile(file) {
  if (!file || !quickReplaceTarget) return;
  try {
    showQrError("");
    const rec = await saveUploadedImageAsset(file, Boolean(quickReplaceTarget.is_logo));
    if (rec) {
      applyImageReplacement(quickReplaceTarget.img_index, rec);
      closeQuickReplaceModal();
    }
  } catch (err) {
    showQrError(err && err.message ? err.message : "Couldn't replace image.");
  }
}

function cloneAttachmentMeta(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const a of list) {
    if (!a || !a.path) continue;
    const key = String(a.path).trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      path: key,
      role: a.role === "logo" ? "logo" : "photo",
      name: String(a.name || key.split("/").pop() || "").slice(0, 80),
      width: Number(a.width) || 0,
      height: Number(a.height) || 0,
    });
  }
  return out;
}

function buildRegenerateRequest(proj) {
  if (!proj) return { prompt: "", attachedImages: [] };
  const hist = Array.isArray(proj.history) ? proj.history : [];
  let endIdx = hist.findIndex((h) => h.id === proj.activeHistoryId);
  if (endIdx < 0) endIdx = hist.length - 1;

  let baseIdx = -1;
  for (let i = endIdx; i >= 0; i--) {
    if (hist[i].kind === "generate" || hist[i].kind === "regen") {
      baseIdx = i;
      break;
    }
  }

  const baseEntry = baseIdx >= 0 ? hist[baseIdx] : null;
  const basePrompt = (baseEntry && baseEntry.prompt) || composerInput.value.trim();
  const followUps = [];
  const attachments = [];

  if (baseEntry && Array.isArray(baseEntry.attachedImages)) {
    attachments.push(...baseEntry.attachedImages);
  }

  const projAssets = projectImages[proj.id] || [];
  const startIdx = baseIdx >= 0 ? baseIdx + 1 : 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const h = hist[i];
    if (!h) continue;
    if (Array.isArray(h.attachedImages) && h.attachedImages.length > 0) {
      attachments.push(...h.attachedImages);
    }
    if (h.kind === "edit" && h.prompt) {
      followUps.push(h.prompt.trim());
    } else if (h.kind === "targeted" && h.prompt) {
      const label = h.targetLabel ? `[${h.targetLabel}] ` : "";
      followUps.push(`${label}${h.prompt.trim()}`);
    } else if (h.kind === "text-edit") {
      if (h.originalText && h.newText && h.originalText !== h.newText) {
        followUps.push(`Change text "${h.originalText}" to "${h.newText}"`);
      } else if (h.prompt) {
        followUps.push(h.prompt.trim());
      }
    } else if (h.kind === "image" && h.targetLabel) {
      const match = projAssets.find((a) => a.path === h.targetLabel);
      if (match) {
        attachments.push({ path: match.path, role: match.role || "photo", name: match.name, width: match.width, height: match.height });
      }
      followUps.push(`Use uploaded image ${h.targetLabel}`);
    }
  }

  if (promptAttachments.length > 0) {
    attachments.push(...promptAttachments);
  }

  const combinedPrompt = followUps.length > 0
    ? `${basePrompt}\n\nAlso apply these follow-up changes in order:\n${followUps.map((f, idx) => `${idx + 1}. ${f}`).join("\n")}`
    : basePrompt;

  return {
    prompt: combinedPrompt,
    attachedImages: cloneAttachmentMeta(attachments),
  };
}

/* ========= Background API Runner + Real Progress + Timeout + Queue ========= */
function enqueueOrRunTask({ prompt, mode, uiKind, target, clearInputs, projectId, attachedImages }) {
  const p = projectId ? projects.find((x) => x.id === projectId) : getActiveProject();
  if (!p) return;
  const outgoingAttachments = Array.isArray(attachedImages)
    ? cloneAttachmentMeta(attachedImages)
    : (clearInputs !== false ? cloneAttachmentMeta(promptAttachments) : []);

  let cleanPrompt = (prompt || "").trim();
  if (!cleanPrompt && outgoingAttachments.length > 0) {
    cleanPrompt = outgoingAttachments.some((a) => a.role === "logo")
      ? "Use the attached logo and images in this website."
      : "Add the attached image(s) naturally into this website.";
  }
  if (!cleanPrompt) {
    showError("Nothing to send yet", mode === "edit" ? "Tell me what you'd like to change first." : "Describe the website you want to build.", false);
    return;
  }

  if (clearInputs !== false) {
    composerInput.value = "";
    composerInput.style.height = "auto";
    floatEditInput.value = "";
    if (promptAttachments.length > 0) {
      promptAttachments = [];
      renderPromptAttachments();
    }
  }

  const effectiveTarget = mode === "edit" ? (target || null) : null;
  const effectiveKind = effectiveTarget ? "targeted" : (uiKind || mode);
  const task = {
    id: uid("task"),
    projectId: p.id,
    prompt: cleanPrompt,
    mode,
    uiKind: effectiveKind,
    target: effectiveTarget ? JSON.parse(JSON.stringify(effectiveTarget)) : null,
    attachedImages: outgoingAttachments,
  };

  if (isBusy) {
    taskQueue.push(task);
    renderQueue();
    renderProjectsRail();
    showToast("Added to queue", `Runs after the current task (${taskQueue.length} queued)`);
    return;
  }

  executeTask(task);
}

async function executeTask(task) {
  const targetProj = projects.find((x) => x.id === task.projectId);
  if (!targetProj) { drainNextQueuedTask(); return; }

  const projHasFiles = sortedFileKeys(targetProj.files).length > 0;
  const effectiveMode = task.uiKind === "regen" ? "generate" : (projHasFiles ? "edit" : "generate");
  const effectiveTarget = effectiveMode === "edit" ? task.target : null;
  const effectiveKind = effectiveTarget ? "targeted" : (task.uiKind || effectiveMode);

  const controller = new AbortController();
  const myTask = {
    ...task,
    mode: effectiveMode,
    uiKind: effectiveKind,
    controller,
    startedAt: Date.now(),
    stoppedByUser: false,
    timedOut: false,
    cancelled: false,
    timeoutId: null,
    wakeupTimer: null,
  };
  activeTask = myTask;

  const retryCtx = {
    projectId: targetProj.id,
    prompt: task.prompt,
    mode: effectiveMode,
    uiKind: effectiveKind,
    target: effectiveTarget,
    attachedImages: cloneAttachmentMeta(task.attachedImages),
  };

  // Timeout guard (95 seconds)
  myTask.timeoutId = setTimeout(() => {
    if (myTask.cancelled) return;
    myTask.timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  if (targetProj.id === activeProjectId) clearError();
  setBusy(true, effectiveKind, targetProj.id);
  setProgressStage("prepare", { server: "Connecting to server", generate: "Generating with AI", validate: "Validating HTML", save: "Saving work" });

  try {
    const filesList = sortedFileKeys(targetProj.files).map((k) => ({ path: k, content: targetProj.files[k] }));
    const activeFile = targetProj.activeFile || "index.html";
    const activeHtml = (targetProj.files && (targetProj.files[activeFile] || targetProj.files["index.html"])) || "";

    const body = {
      prompt: task.prompt,
      mode: effectiveMode,
      active_file: activeFile,
      files: filesList,
      current_html: activeHtml,
    };
    if (effectiveTarget) body.selected_element = effectiveTarget;
    if (Array.isArray(task.attachedImages) && task.attachedImages.length > 0) {
      // Metadata only — NEVER send image bytes or base64 data URLs to the AI
      body.attached_images = task.attachedImages.map((a) => ({
        path: a.path, role: a.role, name: a.name, width: a.width, height: a.height
      }));
    }

    // Step 2: Check server responsiveness (detect cold-start wake-up honestly)
    setProgressStage("server");
    if (thinkingBubbleSub) thinkingBubbleSub.textContent = "Checking server availability...";
    myTask.wakeupTimer = setTimeout(() => {
      if (activeTask === myTask && !myTask.cancelled) {
        workingPillText.textContent = "Server is waking up...";
        thinkingBubbleTitle.textContent = "Server is waking up...";
        if (thinkingBubbleSub) thinkingBubbleSub.textContent = "First request after idle can take a little longer";
        setProgressStage("server", { server: "Server is waking up..." });
      }
    }, 3500);

    try {
      const hRes = await fetch("/api/health/", { signal: controller.signal });
      if (myTask.wakeupTimer) { clearTimeout(myTask.wakeupTimer); myTask.wakeupTimer = null; }
      if (myTask.cancelled || controller.signal.aborted) return;
      if (!hRes.ok) {
        // Proceed to generate which returns structured error
      }
    } catch (hErr) {
      if (myTask.wakeupTimer) { clearTimeout(myTask.wakeupTimer); myTask.wakeupTimer = null; }
      if (myTask.cancelled || controller.signal.aborted) throw hErr;
    }

    // Step 3: Call AI generation endpoint
    setProgressStage("generate");
    workingPillText.textContent = effectiveKind === "targeted" ? "Updating selection..." : "Generating with AI...";
    thinkingBubbleTitle.textContent = effectiveKind === "targeted" ? "Updating selection..." : "Generating with AI...";
    if (thinkingBubbleSub) thinkingBubbleSub.textContent = "Running in background — type to queue next";

    myTask.wakeupTimer = setTimeout(() => {
      if (activeTask === myTask && !myTask.cancelled) {
        if (thinkingBubbleSub) thinkingBubbleSub.textContent = "Still generating — complex pages take a few extra seconds";
      }
    }, 12000);

    const response = await fetch("/api/generate/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (myTask.wakeupTimer) { clearTimeout(myTask.wakeupTimer); myTask.wakeupTimer = null; }

    // CRITICAL: Ignore late responses after cancel/abort!
    if (myTask.cancelled || controller.signal.aborted || activeTask !== myTask) return;

    const data = await response.json().catch(() => ({}));
    if (myTask.cancelled || activeTask !== myTask) return;

    if (!response.ok) {
      const err = new Error(data.detail || data.error || "Please try again in a moment.");
      err.friendlyTitle = data.error || "Something went wrong";
      err.friendlyDetail = data.detail || "We couldn't complete this request right now. Your existing page was kept safe.";
      err.retryable = data.retryable !== false;
      throw err;
    }

    // Step 4: Validate returned HTML before touching the user's working page
    setProgressStage("validate");
    const candidateFiles = (Array.isArray(data.files) && data.files.length > 0)
      ? data.files
      : (data.html ? [{ path: data.active_file || "index.html", content: data.html }] : []);

    const allValid = candidateFiles.length > 0 && candidateFiles.every((f) => f && f.path && validateHtmlClient(f.content));
    if (!allValid) {
      const err = new Error("Incomplete response");
      err.friendlyTitle = "Incomplete or invalid output";
      err.friendlyDetail = "The AI returned cut-off or invalid HTML. Your working page was kept safe—please retry.";
      err.retryable = true;
      throw err;
    }

    if (myTask.cancelled || activeTask !== myTask) return;

    // Step 5: Persist to IndexedDB & render
    setProgressStage("save");
    const latestProj = projects.find((x) => x.id === task.projectId);
    if (!latestProj) return;

    const newFilesMap = {};
    candidateFiles.forEach((f) => { newFilesMap[f.path] = f.content; });

    const nextActive = data.active_file && newFilesMap[data.active_file]
      ? data.active_file
      : (sortedFileKeys(newFilesMap)[0] || "index.html");

    const generatedName = (data.project_name || "").trim();
    const isPlaceholder = /^(New Project|Untitled Project)$/i.test(latestProj.name || "");
    if (generatedName && (!latestProj.hasCustomName && (effectiveMode === "generate" || isPlaceholder))) {
      latestProj.name = generatedName.slice(0, 48);
    }

    latestProj.files = newFilesMap;
    latestProj.activeFile = nextActive;
    if (!Array.isArray(latestProj.openTabs)) latestProj.openTabs = [];
    sortedFileKeys(newFilesMap).forEach((fn) => {
      if (!latestProj.openTabs.includes(fn) && latestProj.openTabs.length < 6) latestProj.openTabs.push(fn);
    });
    if (!latestProj.openTabs.includes(nextActive)) latestProj.openTabs.unshift(nextActive);

    const entry = {
      id: uid("ver"),
      kind: effectiveKind,
      targetLabel: effectiveTarget ? (effectiveTarget.label || "") : "",
      prompt: task.prompt,
      attachedImages: cloneAttachmentMeta(task.attachedImages),
      updatedFiles: data.updated_files || sortedFileKeys(newFilesMap),
      files: JSON.parse(JSON.stringify(newFilesMap)),
      activeFile: nextActive,
      timestamp: new Date().toISOString(),
    };
    latestProj.history.push(entry);
    latestProj.activeHistoryId = entry.id;
    latestProj.updatedAt = new Date().toISOString();
    saveProjects();

    errorRetryTask = null;
    if (activeProjectId === latestProj.id) {
      clearSelection(false);
      renderActiveProject(true);
      if (window.innerWidth < 1024 && mobilePane !== "preview") {
        mobilePreviewDot.classList.remove("hidden");
      }
      showToast(
        `${latestProj.name} ready`,
        `${(data.updated_files || [nextActive]).join(", ")} updated`,
        window.innerWidth < 1024 && mobilePane !== "preview" ? "Preview" : null,
        () => setMobilePane("preview"),
        "success"
      );
    } else {
      renderProjectsRail();
      showToast(
        `${latestProj.name} finished`,
        `${(data.updated_files || [nextActive]).join(", ")} updated in background`,
        "Open",
        () => { switchProject(latestProj.id); setSidebarView("chat"); },
        "success"
      );
    }
  } catch (err) {
    if (myTask.wakeupTimer) { clearTimeout(myTask.wakeupTimer); myTask.wakeupTimer = null; }
    if (myTask.timeoutId) { clearTimeout(myTask.timeoutId); myTask.timeoutId = null; }

    const wasCancelled = myTask.cancelled || myTask.stoppedByUser;
    const wasTimeout = myTask.timedOut;

    // Ignore stray errors if user already cancelled
    if (wasCancelled) {
      if (!composerInput.value.trim() && activeProjectId === task.projectId) {
        composerInput.value = task.prompt;
        autoResizeComposer();
      }
      showToast("Request cancelled", "Your prompt was restored and your page was kept safe.", null, null, "info");
      return;
    }

    if (!composerInput.value.trim() && activeProjectId === task.projectId) {
      composerInput.value = task.prompt;
      autoResizeComposer();
    }

    if (wasTimeout) {
      showError("Request timed out", "The server took too long to respond. Your working page is untouched—please try again.", true, retryCtx);
      showToast("Request timed out", "Your existing page was kept safe.", null, null, "danger");
    } else if (err && err.friendlyTitle) {
      showError(err.friendlyTitle, err.friendlyDetail, err.retryable, retryCtx);
      showToast(err.friendlyTitle, err.friendlyDetail, null, null, "danger");
    } else if (err && /failed to fetch|networkerror|load failed/i.test(String(err.message || ""))) {
      showError("Connection interrupted", "Couldn't reach the server. Check your connection and try again.", true, retryCtx);
      showToast("Connection interrupted", "Couldn't reach the server.", null, null, "danger");
    } else {
      showError("Something went wrong", "We couldn't finish that request. Your existing page was kept safe.", true, retryCtx);
      showToast("Something went wrong", "Please try again shortly.", null, null, "danger");
    }
  } finally {
    if (myTask.wakeupTimer) clearTimeout(myTask.wakeupTimer);
    if (myTask.timeoutId) clearTimeout(myTask.timeoutId);
    if (activeTask === myTask) {
      activeTask = null;
      setBusy(false, effectiveKind, task.projectId);
      drainNextQueuedTask();
    }
  }
}

function drainNextQueuedTask() {
  if (isBusy || taskQueue.length === 0) return;
  const next = taskQueue.shift();
  renderQueue();
  renderProjectsRail();
  executeTask(next);
}

function requestTemplate(args) {
  enqueueOrRunTask({ ...args, clearInputs: true });
}

function submitComposer() {
  const p = getActiveProject();
  const hasFiles = Boolean(p && sortedFileKeys(p.files).length > 0);
  requestTemplate({
    prompt: composerInput.value,
    mode: hasFiles ? "edit" : "generate",
    uiKind: hasFiles ? "edit" : "generate",
    target: hasFiles ? selectedTarget : null,
  });
}

function setTab(tab) {
  activeTab = tab;
  const isPreview = tab === "preview";
  previewPane.classList.toggle("hidden", !isPreview); previewPane.classList.toggle("flex", isPreview);
  studioToolbar.classList.toggle("hidden", !isPreview); studioToolbar.classList.toggle("flex", isPreview);
  previewPagesBar.classList.toggle("hidden", !isPreview || !(getActiveProject() && sortedFileKeys(getActiveProject().files).length > 1));
  codePane.classList.toggle("hidden", isPreview); codePane.classList.toggle("flex", !isPreview);
  tabPreview.setAttribute("aria-selected", String(isPreview)); tabCode.setAttribute("aria-selected", String(!isPreview));
  tabPreview.className = isPreview ? "pill-active inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold transition" : "inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium text-theme-secondary transition hover:text-theme-primary";
  tabCode.className = !isPreview ? "pill-active inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium transition" : "inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium text-theme-secondary transition hover:text-theme-primary";
  if (isPreview && getActiveHtml()) applyViewportLayout();
  updateTargetUI();
}

function downloadSingleFile(filename, content) {
  const clean = filename.toLowerCase().endsWith(".html") ? stripWebloomArtifactsFromHtml(content) : content;
  const mime = filename.toLowerCase().endsWith(".css") ? "text/css;charset=utf-8" : "text/html;charset=utf-8";
  const blob = new Blob([clean], { type: mime });
  downloadBlob(blob, filename);
}

function getProjectSlug(proj) {
  return (proj && proj.name ? proj.name : "webloom-site")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "webloom-site";
}

function closeExportPopover() {
  if (!exportPopover || !btnExportMenu) return;
  exportPopover.classList.add("hidden");
  btnExportMenu.setAttribute("aria-expanded", "false");
}

async function gatherProjectBinaryAssets(projectId) {
  const assets = projectImages[projectId] || [];
  const binaryAssets = [];
  for (const rec of assets) {
    if (!rec.blob) continue;
    const buf = await rec.blob.arrayBuffer();
    binaryAssets.push({ path: rec.path, bytes: new Uint8Array(buf) });
  }
  return binaryAssets;
}

async function exportActiveProject() {
  closeExportPopover();
  const p = getActiveProject();
  if (!p) return;
  const keys = sortedFileKeys(p.files);
  if (keys.length === 0) return;
  const slug = getProjectSlug(p);
  const assets = projectImages[p.id] || [];
  if (keys.length === 1 && assets.length === 0) {
    downloadSingleFile(`${slug}.html`, p.files[keys[0]]);
    showToast("Exported HTML", `${slug}.html downloaded`, null, null, "success");
  } else {
    const binaryAssets = await gatherProjectBinaryAssets(p.id);
    const zipBlob = buildZipBlob(p.files, binaryAssets);
    downloadBlob(zipBlob, `${slug}.zip`);
    showToast("Exported ZIP", `${slug}.zip includes ${keys.length} page(s) and ${binaryAssets.length} asset(s)`, null, null, "success");
  }
}

async function exportStandaloneOfflineZip() {
  closeExportPopover();
  const p = getActiveProject();
  if (!p) return;
  const keys = sortedFileKeys(p.files);
  if (keys.length === 0) return;
  const slug = getProjectSlug(p);
  const { files: offlineFiles, css } = buildStandaloneExportFiles(p.files, "styles.css");
  const bundleFiles = { ...offlineFiles, "styles.css": css };
  const binaryAssets = await gatherProjectBinaryAssets(p.id);
  const zipBlob = buildZipBlob(bundleFiles, binaryAssets);
  downloadBlob(zipBlob, `${slug}-offline.zip`);
  showToast("Standalone ZIP ready", "Works offline with styles.css (no CDN needed)", null, null, "success");
}

function exportStandaloneCssOnly() {
  closeExportPopover();
  const p = getActiveProject();
  if (!p) return;
  const keys = sortedFileKeys(p.files);
  if (keys.length === 0) return;
  const slug = getProjectSlug(p);
  const css = extractStandaloneCss(p.files);
  downloadSingleFile(`${slug}-styles.css`, css);
  showToast("CSS exported", `Saved ${slug}-styles.css for offline use`, null, null, "success");
}

async function copyHtml(btn, labelEl) {
  const html = getActiveHtml();
  if (!html) return;
  try {
    await navigator.clipboard.writeText(html);
    const orig = labelEl ? labelEl.textContent : btn.textContent;
    if (labelEl) labelEl.textContent = "Copied!"; else btn.textContent = "Copied!";
    setTimeout(() => { if (labelEl) labelEl.textContent = orig; else btn.textContent = orig; }, 1400);
  } catch { showError("Couldn't copy automatically. Copy from Inspect & Code instead."); }
}

function autoResizeComposer() {
  composerInput.style.height = "auto";
  composerInput.style.height = Math.min(140, composerInput.scrollHeight) + "px";
}

/* ========= Events ========= */
function handleCreateNewProject() {
  createProject("New Project");
  clearSelection(false);
  clearError();
  composerInput.value = "";
  composerInput.style.height = "auto";
  setSidebarOpen(true);
  if (window.innerWidth < 1024) setMobilePane("chat");
  else setSidebarView("chat");
  renderActiveProject(false);
  composerInput.focus();
}

btnToggleProjects.addEventListener("click", () => setSidebarOpen(!sidebarOpen));
btnProjectsExpand.addEventListener("click", () => setSidebarView(sidebarView === "projects" ? "chat" : "projects"));
btnProjectsPill.addEventListener("click", () => setSidebarView(sidebarView === "projects" ? "chat" : "projects"));
btnBackToChat.addEventListener("click", () => setSidebarView("chat"));
btnNewProject.addEventListener("click", handleCreateNewProject);
btnNewProjectInline.addEventListener("click", handleCreateNewProject);
projectSearch.addEventListener("input", renderProjectsRail);
document.querySelectorAll("[data-mobile-nav]").forEach((btn) => {
  btn.addEventListener("click", () => setMobilePane(btn.getAttribute("data-mobile-nav")));
});
btnToggleExplorer.addEventListener("click", () => setExplorerDrawerOpen(!ideExplorerPanel.classList.contains("is-open")));
ideExplorerBackdrop.addEventListener("click", () => setExplorerDrawerOpen(false));
btnProjectBreadcrumb.addEventListener("click", () => {
  const p = getActiveProject();
  if (!p) return;
  setSidebarOpen(true);
  setMobilePane("projects");
  renamingProjectId = p.id;
  renderProjectsRail();
});
btnRetryRequest.addEventListener("click", () => {
  if (errorRetryTask) {
    enqueueOrRunTask({
      ...errorRetryTask,
      attachedImages: cloneAttachmentMeta(errorRetryTask.attachedImages),
      clearInputs: true,
    });
  }
});
btnDismissStorageWarn.addEventListener("click", () => {
  storageWarning.classList.add("hidden");
  storageWarning.classList.remove("flex");
});
btnHelpTip.addEventListener("click", (e) => {
  e.stopPropagation();
  showTip(firstTimeTip.classList.contains("hidden"));
});
btnCloseTip.addEventListener("click", dismissTip);
btnGotItTip.addEventListener("click", dismissTip);
btnImages.addEventListener("click", openImagesModal);
btnCloseImages.addEventListener("click", closeImagesModal);
imagesModal.addEventListener("click", (e) => { if (e.target === imagesModal) closeImagesModal(); });

// Prompt box image attach (button + paste Ctrl+V + drag & drop)
btnAttachPromptImage.addEventListener("click", () => {
  inputPromptImage.value = "";
  inputPromptImage.click();
});
inputPromptImage.addEventListener("change", () => {
  if (inputPromptImage.files && inputPromptImage.files.length) addPromptImageFiles(inputPromptImage.files);
});
composerInput.addEventListener("paste", (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  const imgFiles = [];
  for (const item of items) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      const f = item.getAsFile();
      if (f) imgFiles.push(f);
    }
  }
  if (imgFiles.length > 0) {
    e.preventDefault();
    addPromptImageFiles(imgFiles);
  }
});
["dragenter", "dragover"].forEach((ev) => {
  composerCard.addEventListener(ev, (e) => {
    e.preventDefault();
    composerCard.classList.add("is-drag-over");
  });
});
["dragleave", "drop"].forEach((ev) => {
  composerCard.addEventListener(ev, (e) => {
    e.preventDefault();
    if (ev === "drop" || !composerCard.contains(e.relatedTarget)) {
      composerCard.classList.remove("is-drag-over");
    }
  });
});
composerCard.addEventListener("drop", (e) => {
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files.length) addPromptImageFiles(files);
});

// Floating Pick bar "Replace image" button
btnFloatReplaceImg.addEventListener("click", () => {
  if (!selectedTarget || selectedTarget.tag !== "img" || selectedTarget.img_index < 0) return;
  const p = getActiveProject();
  const doc = p && p.files[p.activeFile] ? new DOMParser().parseFromString(p.files[p.activeFile], "text/html") : null;
  const imgEl = doc ? doc.querySelectorAll("img")[selectedTarget.img_index] : null;
  openQuickReplaceModal({
    img_index: selectedTarget.img_index,
    src: imgEl ? (imgEl.getAttribute("src") || "") : "",
    alt: imgEl ? (imgEl.getAttribute("alt") || "") : "",
    is_logo: Boolean(selectedTarget.is_logo),
  });
});

// Quick Replace modal events
btnCloseQr.addEventListener("click", closeQuickReplaceModal);
quickReplaceModal.addEventListener("click", (e) => { if (e.target === quickReplaceModal) closeQuickReplaceModal(); });
inputQrFile.addEventListener("change", () => {
  const f = inputQrFile.files && inputQrFile.files[0];
  inputQrFile.value = "";
  if (f) handleQuickReplaceFile(f);
});
["dragenter", "dragover"].forEach((ev) => {
  qrDropzone.addEventListener(ev, (e) => { e.preventDefault(); qrDropzone.classList.add("is-drag-over"); });
});
["dragleave", "drop"].forEach((ev) => {
  qrDropzone.addEventListener(ev, (e) => { e.preventDefault(); qrDropzone.classList.remove("is-drag-over"); });
});
qrDropzone.addEventListener("drop", (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) handleQuickReplaceFile(f);
});
inputUploadLibrary.addEventListener("change", async () => {
  const file = inputUploadLibrary.files && inputUploadLibrary.files[0];
  inputUploadLibrary.value = "";
  if (!file) return;
  try {
    showImagesError("");
    const rec = await saveUploadedImageAsset(file, /logo/i.test(file.name));
    if (rec) {
      renderImagesModal();
      renderActiveFileContent(false);
      showToast("Image uploaded", `Saved as ${rec.path} (${formatBytes(rec.size)})`, null, null, "success");
    }
  } catch (err) {
    showImagesError(err && err.message ? err.message : "Upload failed.");
  }
});
inputReplaceImage.addEventListener("change", async () => {
  const file = inputReplaceImage.files && inputReplaceImage.files[0];
  const idx = replacingImgIndex;
  replacingImgIndex = null;
  inputReplaceImage.value = "";
  if (!file || idx === null) return;
  try {
    showImagesError("");
    const p = getActiveProject();
    const doc = p && p.files[p.activeFile] ? new DOMParser().parseFromString(p.files[p.activeFile], "text/html") : null;
    const imgEl = doc ? doc.querySelectorAll("img")[idx] : null;
    const isLogo = imgEl ? (/logo|brand|icon|avatar/i.test(`${imgEl.alt} ${imgEl.className}`) || Boolean(imgEl.closest("header, nav"))) : false;
    const rec = await saveUploadedImageAsset(file, isLogo);
    if (rec) applyImageReplacement(idx, rec);
  } catch (err) {
    showImagesError(err && err.message ? err.message : "Couldn't replace image.");
  }
});
btnStopTask.addEventListener("click", stopActiveTask);
btnStopBubble.addEventListener("click", stopActiveTask);
btnStopPill.addEventListener("click", stopActiveTask);
btnClearQueue.addEventListener("click", () => {
  taskQueue = [];
  renderQueue();
  renderProjectsRail();
});

btnAddFile.addEventListener("click", () => {
  newFileForm.classList.toggle("hidden");
  if (!newFileForm.classList.contains("hidden")) { newFileInput.value = ""; newFileInput.focus(); }
});
newFileInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") newFileForm.classList.add("hidden");
  if (e.key === "Enter") {
    const p = getActiveProject(); if (!p) return;
    const fname = sanitizeFilename(newFileInput.value, "page.html");
    if (!(fname in p.files)) p.files[fname] = blankPageHtml(fname);
    newFileForm.classList.add("hidden");
    p.updatedAt = new Date().toISOString();
    setActiveFile(fname, false);
    renderProjectsRail();
  }
});

btnThemeMenu.addEventListener("click", (e) => {
  e.stopPropagation(); closeDevicePopover(); closeExportPopover();
  const open = themePopover.classList.contains("hidden");
  themePopover.classList.toggle("hidden", !open); btnThemeMenu.setAttribute("aria-expanded", String(open));
});
btnDeviceMenu.addEventListener("click", (e) => {
  e.stopPropagation(); closeThemePopover(); closeExportPopover();
  const open = devicePopover.classList.contains("hidden");
  devicePopover.classList.toggle("hidden", !open); btnDeviceMenu.setAttribute("aria-expanded", String(open));
});
if (btnExportMenu && exportPopover) {
  btnExportMenu.addEventListener("click", (e) => {
    e.stopPropagation(); closeThemePopover(); closeDevicePopover();
    const open = exportPopover.classList.contains("hidden");
    exportPopover.classList.toggle("hidden", !open);
    btnExportMenu.setAttribute("aria-expanded", String(open));
  });
}
if (btnExportDefault) btnExportDefault.addEventListener("click", exportActiveProject);
if (btnExportStandaloneZip) btnExportStandaloneZip.addEventListener("click", exportStandaloneOfflineZip);
if (btnExportActiveHtml) btnExportActiveHtml.addEventListener("click", () => {
  closeExportPopover();
  const p = getActiveProject();
  if (p && getActiveHtml()) downloadSingleFile(p.activeFile, getActiveHtml());
});
if (btnExportStandaloneCss) btnExportStandaloneCss.addEventListener("click", exportStandaloneCssOnly);
document.addEventListener("click", (e) => {
  if (!themePickerRoot.contains(e.target)) closeThemePopover();
  if (!devicePickerRoot.contains(e.target)) closeDevicePopover();
  if (exportPickerRoot && !exportPickerRoot.contains(e.target)) closeExportPopover();
});

document.querySelectorAll(".cat-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dev = ALL_DEVICES.find((d) => d.id === CATEGORY_DEFAULTS[btn.getAttribute("data-cat")]);
    if (dev) selectDevice(dev);
  });
});
btnApplyCustom.addEventListener("click", () => {
  const w = Math.max(240, Math.min(2560, parseInt(customWidthInput.value, 10) || 1024));
  const h = Math.max(320, Math.min(2560, parseInt(customHeightInput.value, 10) || 768));
  isLandscape = false;
  const kind = w <= 500 ? "phone" : w <= 1024 ? "tablet" : w <= 1366 ? "laptop" : "desktop";
  selectDevice({ id: "custom", name: "Custom", cat: kind === "phone" ? "mobile" : kind, width: w, height: h, kind });
  closeDevicePopover();
});
btnRotate.addEventListener("click", () => { if (!btnRotate.disabled) { isLandscape = !isLandscape; applyViewportLayout(); } });
btnZoomToggle.addEventListener("click", () => { fitZoom = !fitZoom; applyViewportLayout(); });

modeOffBtn.addEventListener("click", () => { clearSelection(true); setSelectMode("off"); });
modeTextBtn.addEventListener("click", () => { clearSelection(true); setSelectMode(selectMode === "text" ? "off" : "text"); });
modeElementBtn.addEventListener("click", () => setSelectMode(selectMode === "element" ? "off" : "element"));
modeLassoBtn.addEventListener("click", () => setSelectMode(selectMode === "lasso" ? "off" : "lasso"));
btnClearTargetSidebar.addEventListener("click", () => clearSelection(true));
btnClearTargetFloat.addEventListener("click", () => clearSelection(true));

document.querySelectorAll(".preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const txt = PRESETS[btn.getAttribute("data-preset")];
    if (txt) { composerInput.value = txt; autoResizeComposer(); composerInput.focus(); clearError(); }
  });
});
document.querySelectorAll(".quick-edit-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const txt = btn.getAttribute("data-quick-edit") || "";
    composerInput.value = txt; floatEditInput.value = txt; autoResizeComposer();
    (selectedTarget ? floatEditInput : composerInput).focus(); clearError();
  });
});

btnSend.addEventListener("click", submitComposer);
btnFloatApply.addEventListener("click", () => requestTemplate({ prompt: floatEditInput.value, mode: "edit", uiKind: "targeted", target: selectedTarget }));
btnRegenerate.addEventListener("click", () => {
  const p = getActiveProject(); if (!p) return;
  const regenReq = buildRegenerateRequest(p);
  requestTemplate({
    prompt: regenReq.prompt,
    mode: "generate",
    uiKind: "regen",
    attachedImages: regenReq.attachedImages,
  });
});

composerInput.addEventListener("input", () => { autoResizeComposer(); if (selectedTarget) floatEditInput.value = composerInput.value; });
floatEditInput.addEventListener("input", () => { composerInput.value = floatEditInput.value; autoResizeComposer(); });
composerInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitComposer(); } });
floatEditInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); requestTemplate({ prompt: floatEditInput.value, mode: "edit", uiKind: "targeted", target: selectedTarget }); } });

codeModeSelectBtn.addEventListener("click", () => setCodeViewMode("select"));
codeModeRawBtn.addEventListener("click", () => setCodeViewMode("raw"));
btnSaveRawCode.addEventListener("click", () => {
  const p = getActiveProject(); if (!p) return;
  const updated = codeRawEditor.value.trim();
  if (!updated) { showError("HTML cannot be empty."); return; }
  p.files[p.activeFile] = updated;
  p.history.push({
    id: uid("ver"),
    kind: "manual",
    targetLabel: p.activeFile,
    prompt: `Edited ${p.activeFile} directly`,
    updatedFiles: [p.activeFile],
    files: JSON.parse(JSON.stringify(p.files)),
    activeFile: p.activeFile,
    timestamp: new Date().toISOString(),
  });
  p.activeHistoryId = p.history[p.history.length - 1].id;
  p.updatedAt = new Date().toISOString();
  saveProjects();
  setCodeViewMode("select");
  setTab("preview");
  renderActiveProject(true);
});

function openResetConfirmModal() {
  const p = getActiveProject();
  if (!p) return;
  captureModalTrigger();
  const pageCount = sortedFileKeys(p.files).length;
  const verCount = (p.history || []).length;
  resetConfirmProjectName.textContent = p.name || "this project";
  resetConfirmDetail.textContent = `This will remove ${pageCount} page(s) and ${verCount} version(s). This cannot be undone.`;
  resetConfirmModal.classList.remove("hidden");
  resetConfirmModal.classList.add("flex");
  btnCancelReset.focus();
}
function closeResetConfirmModal() {
  const wasOpen = !resetConfirmModal.classList.contains("hidden");
  resetConfirmModal.classList.add("hidden");
  resetConfirmModal.classList.remove("flex");
  if (wasOpen) restoreModalFocus();
}
function performProjectReset() {
  const p = getActiveProject();
  closeResetConfirmModal();
  if (!p) return;
  p.files = {}; p.activeFile = "index.html"; p.openTabs = []; p.history = []; p.activeHistoryId = null; p.updatedAt = new Date().toISOString();
  saveProjects(); clearSelection(false); renderActiveProject(false);
  showToast("Project reset", `${p.name} has been cleared`, null, null, "info");
}

btnClearHistory.addEventListener("click", openResetConfirmModal);
btnCloseResetModal.addEventListener("click", closeResetConfirmModal);
btnCancelReset.addEventListener("click", closeResetConfirmModal);
btnConfirmReset.addEventListener("click", performProjectReset);
resetConfirmModal.addEventListener("click", (e) => {
  if (e.target === resetConfirmModal) closeResetConfirmModal();
});

// Modal focus trapping & Escape handling (plus explorer drawer close)
document.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    const openModal = getActiveOpenModal();
    if (openModal) {
      const focusable = getFocusableInModal(openModal);
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !openModal.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !openModal.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
  }
  if (e.key === "Escape") {
    closeThemePopover(); closeDevicePopover(); closeExportPopover(); closeImagesModal(); closeQuickReplaceModal(); closeResetConfirmModal(); newFileForm.classList.add("hidden");
    setExplorerDrawerOpen(false);
    if (!firstTimeTip.classList.contains("hidden")) dismissTip();
    else if (renamingProjectId) { renamingProjectId = null; renderProjectsRail(); }
    else if (sidebarView === "projects") setSidebarView("chat");
    else if (selectedTarget) clearSelection(true);
    else if (selectMode !== "off") setSelectMode("off");
  }
});

window.addEventListener("message", (e) => {
  if (!isValidInspectorMessage(e, previewIframe)) return;
  const msg = e.data;
  if (msg.type === "ready") {
    postToIframe({ type: "set-accent", accent: THEME_ACCENTS[currentTheme] || "#4f46e5" });
    postToIframe({ type: "set-mode", mode: selectMode });
    postToIframe({ type: "get-viewport" });
  } else if (msg.type === "viewport-info" && typeof msg.innerWidth === "number") {
    measuredIframeDims = { width: Math.round(msg.innerWidth), height: Math.round(msg.innerHeight) };
    if (activeDevice.width) {
      viewportMetaDims.textContent = `${measuredIframeDims.width} × ${measuredIframeDims.height}px`;
    }
  } else if (msg.type === "text-edited" && msg.payload) {
    applyDirectTextEdit(msg.payload);
  } else if (msg.type === "replace-image-click" && msg.payload) {
    openQuickReplaceModal(msg.payload);
  } else if (msg.type === "navigate" && msg.href) {
    const p = getActiveProject();
    const fname = sanitizeFilename(msg.href, "index.html");
    if (p && p.files && fname in p.files) setActiveFile(fname, true);
  } else if (msg.type === "selected" && msg.payload) {
    codeSelStart = null; codeSelEnd = null; codeSelAnchor = null; paintCodeSelection();
    selectedTarget = msg.payload;
    updateTargetUI();
    floatEditInput.focus();
  } else if (msg.type === "cleared") {
    clearSelection(false);
  } else if (msg.type === "escape") {
    if (selectedTarget) clearSelection(true);
    else setSelectMode("off");
  }
});

btnDismissError.addEventListener("click", clearError);
tabPreview.addEventListener("click", () => setTab("preview"));
tabCode.addEventListener("click", () => setTab("code"));
btnCopy.addEventListener("click", () => copyHtml(btnCopy, copyLabel));
btnCopyCode.addEventListener("click", () => copyHtml(btnCopyCode, null));
btnDownloadFile.addEventListener("click", () => {
  const p = getActiveProject();
  if (p && getActiveHtml()) downloadSingleFile(p.activeFile, getActiveHtml());
});
btnDownload.addEventListener("click", exportActiveProject);

let resizeRaf = null;
window.addEventListener("resize", () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    if (window.innerWidth >= 1024 && !sidebarOpen) {
      setSidebarOpen(false);
    } else if (window.innerWidth >= 1024 && sidebarOpen) {
      setSidebarOpen(true);
    }
    if (getActiveHtml() && activeTab === "preview") applyViewportLayout();
  });
});
window.addEventListener("orientationchange", () => scheduleViewportLayout());
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => scheduleViewportLayout());
}

/* ========= Init (async IndexedDB hydration) ========= */
(async function init() {
  setTheme(currentTheme);
  renderDeviceOptions();
  initPreviewResizeObserver();
  await loadProjects();
  setSidebarOpen(true);
  setSidebarView("chat");
  setTab("preview");
  if (window.innerWidth < 1024) setMobilePane("chat");
  else document.body.setAttribute("data-mobile-pane", "chat");
  setSelectMode("off");
  setCodeViewMode("select");
  renderActiveProject(false);
  maybeShowFirstTimeTip();
})();
