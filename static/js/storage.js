/* Webloom Studio — IndexedDB Persistence (Zero-DB Browser Storage) */

/* ========= IndexedDB Persistence (Projects, Pages, Versions & Images) ========= */
function showStorageWarning(msg) {
  storageFailed = true;
  storageWarningMsg.textContent = msg || "Your browser couldn't save changes locally. Export your work before closing this tab.";
  storageWarning.classList.remove("hidden");
  storageWarning.classList.add("flex");
}

function openWebloomDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  if (typeof indexedDB === "undefined") {
    showStorageWarning("IndexedDB isn't available in this browser. Changes may not survive refresh.");
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; resolve(val); } };
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("projects")) {
          db.createObjectStore("projects", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("images")) {
          const imgStore = db.createObjectStore("images", { keyPath: "id" });
          imgStore.createIndex("projectId", "projectId", { unique: false });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        dbInstance = req.result;
        dbInstance.onversionchange = () => { dbInstance.close(); dbInstance = null; };
        finish(dbInstance);
      };
      req.onerror = () => {
        showStorageWarning("Couldn't open browser storage (IndexedDB). Export your work to avoid losing changes.");
        finish(null);
      };
      req.onblocked = () => finish(null);
    } catch {
      showStorageWarning("Browser storage is blocked. Changes may not survive a refresh.");
      finish(null);
    }
  });
}

function dbGetAll(storeName) {
  return openWebloomDB().then((db) => {
    if (!db) return [];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  });
}

function dbGetMeta(key) {
  return openWebloomDB().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction("meta", "readonly");
      const req = tx.objectStore("meta").get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => resolve(null);
    });
  });
}

function dbPutMeta(key, value) {
  return openWebloomDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("meta", "readwrite");
        tx.objectStore("meta").put({ key, value });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => { showStorageWarning("Failed to save workspace state."); resolve(false); };
      } catch {
        showStorageWarning("Failed to save workspace state.");
        resolve(false);
      }
    });
  });
}

function dbPutProject(proj) {
  return openWebloomDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("projects", "readwrite");
        tx.objectStore("projects").put(proj);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => {
          showStorageWarning("Couldn't save project to IndexedDB (storage may be full).");
          resolve(false);
        };
      } catch {
        showStorageWarning("Couldn't save project to IndexedDB.");
        resolve(false);
      }
    });
  });
}

function dbDeleteProject(projectId) {
  return openWebloomDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(["projects", "images"], "readwrite");
        tx.objectStore("projects").delete(projectId);
        const imgStore = tx.objectStore("images");
        const idx = imgStore.index("projectId");
        const req = idx.getAllKeys(projectId);
        req.onsuccess = () => {
          (req.result || []).forEach((k) => imgStore.delete(k));
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  });
}

function dbPutImage(record) {
  return openWebloomDB().then((db) => {
    if (!db) {
      showStorageWarning("Couldn't save uploaded image locally (IndexedDB unavailable).");
      return false;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("images", "readwrite");
        tx.objectStore("images").put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => {
          showStorageWarning("Couldn't save uploaded image—storage may be full.");
          resolve(false);
        };
      } catch {
        showStorageWarning("Couldn't save uploaded image to browser storage.");
        resolve(false);
      }
    });
  });
}

function dbDeleteImage(imageId) {
  return openWebloomDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("images", "readwrite");
        tx.objectStore("images").delete(imageId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Read failed"));
    reader.readAsDataURL(blob);
  });
}

function saveProjects() {
  const active = getActiveProject();
  if (active) dbPutProject(active);
  projects.forEach((p) => { if (!active || p.id !== active.id) dbPutProject(p); });
  if (activeProjectId) dbPutMeta("activeProjectId", activeProjectId);
  // Lightweight fallback hint only for small active id; full data lives in IndexedDB
  try {
    if (activeProjectId) localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
  } catch {}
}

function createProject(initialName) {
  const p = {
    id: uid("proj"),
    name: initialName || "New Project",
    hasCustomName: false,
    files: {},
    activeFile: "index.html",
    openTabs: [],
    history: [],
    activeHistoryId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  projects.unshift(p);
  projectImages[p.id] = [];
  activeProjectId = p.id;
  saveProjects();
  return p;
}

async function loadProjects() {
  try {
    const dbProjects = await dbGetAll("projects");
    const savedMetaActive = await dbGetMeta("activeProjectId");
    const dbImages = await dbGetAll("images");

    projectImages = {};
    for (const rec of dbImages) {
      if (!rec || !rec.projectId) continue;
      if (!projectImages[rec.projectId]) projectImages[rec.projectId] = [];
      projectImages[rec.projectId].push(rec);
      if (rec.blob) {
        try { imageDataUrlCache[rec.id] = await blobToDataUrl(rec.blob); } catch {}
      }
    }

    if (Array.isArray(dbProjects) && dbProjects.length > 0) {
      projects = dbProjects.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
      const wanted = savedMetaActive || localStorage.getItem(ACTIVE_PROJECT_KEY);
      activeProjectId = projects.some((p) => p.id === wanted) ? wanted : projects[0].id;
      return;
    }
  } catch {
    showStorageWarning("Couldn't read saved projects from browser storage.");
  }

  // One-time migration from legacy localStorage
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        projects = parsed;
        const savedActive = localStorage.getItem(ACTIVE_PROJECT_KEY);
        activeProjectId = projects.some((p) => p.id === savedActive) ? savedActive : projects[0].id;
        saveProjects();
        return;
      }
    }
  } catch {}

  // One-time migration from legacy sessionStorage
  try {
    const legacyRaw = sessionStorage.getItem(LEGACY_HISTORY_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy) && legacy.length > 0) {
        const last = legacy[legacy.length - 1];
        const p = createProject(deriveProjectName(last.basePrompt || last.prompt));
        p.files = { "index.html": last.html };
        p.activeFile = "index.html";
        p.openTabs = ["index.html"];
        p.history = legacy.map((item) => ({
          id: item.id || uid("ver"),
          kind: item.kind || "generate",
          targetLabel: item.targetLabel || "",
          prompt: item.prompt || "",
          files: { "index.html": item.html || "" },
          activeFile: "index.html",
          timestamp: item.timestamp || new Date().toISOString(),
        }));
        p.activeHistoryId = p.history[p.history.length - 1].id;
        saveProjects();
        return;
      }
    }
  } catch {}

  createProject("New Project");
}

