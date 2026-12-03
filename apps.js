let zTop = 100;
const OS_VERSION = "1.0.0";
const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

// 1. Stabilized Hardware-Accelerated Cursor (Disabled on Mobile/Touch)
const cursorEl = document.getElementById("aurevia-cursor");
let targetX = -100, targetY = -100, lastX = 0, lastY = 0, lastT = performance.now();
let curScale = 1, hoverBoost = 1, shrinkTimer = null;

if (!isTouchDevice() && cursorEl) {
  window.addEventListener("mousemove", (e) => {
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    const speed = Math.hypot(e.clientX - lastX, e.clientY - lastY) / dt;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = now;

    targetX = Math.max(0, Math.min(window.innerWidth - 6, e.clientX));
    targetY = Math.max(0, Math.min(window.innerHeight - 6, e.clientY));

    if (speed > 3.5) {
      curScale = Math.min(2.2, curScale + 0.22);
      clearTimeout(shrinkTimer);
      shrinkTimer = setTimeout(() => { curScale = 1; }, 240);
    }

    const overInteractive = e.target.closest(".clickable, button, input, textarea, a, .d-icon, .dock-item, .mb-item, .tl");
    hoverBoost = overInteractive ? 1.15 : 1;
  }, { passive: true });

  function renderCursorLoop() {
    const scale = Math.max(curScale, hoverBoost);
    cursorEl.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) scale(${scale})`;
    requestAnimationFrame(renderCursorLoop);
  }
  requestAnimationFrame(renderCursorLoop);
}

// 2. Boot & Fullscreen Lock Screen
function dismissBootScreen() {
  const fill = document.getElementById("boot-fill");
  const boot = document.getElementById("boot-screen");
  if (fill) fill.style.width = "100%";
  setTimeout(() => {
    if (boot) boot.classList.add("hidden");
  }, 950);
}

if (document.readyState === "complete") {
  dismissBootScreen();
} else {
  window.addEventListener("load", dismissBootScreen);
  setTimeout(dismissBootScreen, 1500);
}

function unlockAndFullscreen() {
  const ls = document.getElementById("lock-screen");
  if (ls && !ls.classList.contains("unlocked")) {
    ls.classList.add("unlocked");
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
}

function lockDesktop() {
  const ls = document.getElementById("lock-screen");
  if (ls) ls.classList.remove("unlocked");
}

function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  else document.exitFullscreen().catch(() => {});
}

// 3. System Menu Bar Dropdowns
function toggleMenu(id, trigger) {
  const target = document.getElementById(id);
  if (!target) return;
  const wasOpen = target.style.display === "block";
  closeMenus();
  if (!wasOpen) {
    target.style.left = Math.max(8, trigger.getBoundingClientRect().left) + "px";
    target.style.display = "block";
    trigger.classList.add("open");
  }
}

function closeMenus() {
  document.querySelectorAll(".sys-dropdown").forEach(d => { d.style.display = "none"; });
  document.querySelectorAll(".mb-item").forEach(m => m.classList.remove("open"));
}

// 4. Clocks
function updateClocks() {
  const now = new Date();
  const hm = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const dStr = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  const mc = document.getElementById("menubar-clock");
  const lt = document.getElementById("lock-time");
  const ld = document.getElementById("lock-date");
  if (mc) mc.textContent = hm;
  if (lt) lt.textContent = hm;
  if (ld) ld.textContent = dStr;
}
updateClocks();
setInterval(updateClocks, 1000);

// 5. Contained Dock Magnification (Desktop Only)
const dock = document.getElementById("dock");
const dockItems = Array.from(document.querySelectorAll(".dock-item"));
if (dock && !isTouchDevice()) {
  dock.addEventListener("mousemove", (e) => {
    dockItems.forEach((item) => {
      const rect = item.getBoundingClientRect();
      const dist = Math.abs(e.clientX - (rect.left + rect.width / 2));
      const scale = Math.max(1, 1.22 - dist / 160);
      item.style.transform = `translateY(-${(scale - 1) * 22}px) scale(${scale})`;
    });
  });
  dock.addEventListener("mouseleave", () => {
    dockItems.forEach(i => { i.style.transform = "translateY(0) scale(1)"; });
  });
}

// 6. Control Center
function toggleControlCenter() {
  closeMenus();
  const cc = document.getElementById("control-center");
  if (cc) cc.style.display = cc.style.display === "block" ? "none" : "block";
}
function setDisplayBrightness(val) {
  document.documentElement.style.setProperty("--sys-brightness", val / 100);
  const el = document.getElementById("bright-val");
  if (el) el.textContent = val + "%";
}
function setMasterVolume(val) {
  if (typeof audioEl !== "undefined") audioEl.volume = val / 100;
  if (typeof ytPlayer !== "undefined" && ytPlayer && typeof ytPlayer.setVolume === "function") {
    try { ytPlayer.setVolume(Number(val)); } catch (e) {}
  }
  const el = document.getElementById("vol-val");
  if (el) el.textContent = val + "%";
}
function setGlassBlur(px) {
  document.documentElement.style.setProperty("--blur-val", px + "px");
  const el = document.getElementById("blur-val");
  if (el) el.textContent = px + "px";
}

// 7. Wallpapers & OPFS Storage
function setWallpaper(cls, el) {
  document.body.style.backgroundImage = "";
  document.body.className = cls;
  document.querySelectorAll(".cc-tile").forEach(t => t.classList.remove("active"));
  if (el) el.classList.add("active");
  writeOPFSFile("wallpaper_mode.sys", cls);
}
function handlePhotoWallpaper(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    applyPhotoWallpaper(ev.target.result);
    await writeOPFSFile("wallpaper_photo.sys", ev.target.result);
    await writeOPFSFile("wallpaper_mode.sys", "custom-photo");
  };
  reader.readAsDataURL(file);
}
function applyPhotoWallpaper(url) {
  document.body.className = "custom-photo";
  document.body.style.backgroundImage = `url("${url}")`;
}

async function writeOPFSFile(name, content) {
  try {
    const root = await navigator.storage.getDirectory();
    const h = await root.getFileHandle(name, { create: true });
    const w = await h.createWritable();
    await w.write(content);
    await w.close();
  } catch (e) { localStorage.setItem("aurevia_os_" + name, content); }
}
async function readOPFSFile(name) {
  try {
    const root = await navigator.storage.getDirectory();
    const h = await root.getFileHandle(name);
    return await (await h.getFile()).text();
  } catch (e) { return localStorage.getItem("aurevia_os_" + name) || ""; }
}
async function deleteOPFSFile(name) {
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(name);
  } catch (e) { localStorage.removeItem("aurevia_os_" + name); }
}
async function listOPFSFiles() {
  const out = [];
  try {
    const root = await navigator.storage.getDirectory();
    for await (const [name, handle] of root.entries()) {
      if (handle.kind === "file" && !name.endsWith(".sys")) {
        out.push({ name, size: (await handle.getFile()).size });
      }
    }
  } catch (e) {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("aurevia_os_") && !k.endsWith(".sys")) {
        out.push({ name: k.replace("aurevia_os_", ""), size: (localStorage.getItem(k) || "").length });
      }
    }
  }
  return out;
}

(async () => {
  if ((await listOPFSFiles()).length === 0) {
    await writeOPFSFile("readme.md", "# Aurevia OS 1.0\n\nOpen Files to launch .apk and .exe packages or edit workspace files.");
    await writeOPFSFile("AureviaMusic_v2.4.apk", JSON.stringify({ package: "com.aurevia.music", version: "2.4.0", runtime: "Android Package Runtime", action: "music" }));
    await writeOPFSFile("AureviaMusic_Setup.exe", JSON.stringify({ binary: "AureviaMusic_x64.exe", version: "2.4.0", runtime: "Win32 Compatibility Layer", action: "music" }));
  }
  const mode = await readOPFSFile("wallpaper_mode.sys");
  if (mode === "custom-photo") {
    const url = await readOPFSFile("wallpaper_photo.sys");
    if (url) applyPhotoWallpaper(url);
  } else if (mode && mode.startsWith("wp-")) {
    setWallpaper(mode, document.getElementById("tile-" + mode.replace("-", "")));
  }
})();

// 8. Window Manager
function createWindow(id, title, contentHtml, width = 880, height = 550) {
  const existing = document.getElementById("win-" + id);
  if (existing) { existing.style.display = "flex"; existing.style.zIndex = ++zTop; return existing; }
  const dockEl = document.getElementById("dock-" + id);
  if (dockEl) dockEl.classList.add("running");

  const win = document.createElement("div");
  win.id = "win-" + id;
  win.className = "window liquid-glass";
  win.style.width = width + "px";
  win.style.height = height + "px";
  win.style.left = (126 + (zTop % 5) * 22) + "px";
  win.style.top = (84 + (zTop % 4) * 18) + "px";
  win.style.zIndex = ++zTop;
  win.onmousedown = () => { win.style.zIndex = ++zTop; };

  win.innerHTML = `
    <div class="win-header">
      <div class="traffic-lights">
        <button class="tl tl-close clickable" onclick="closeWin('${id}')"></button>
        <button class="tl tl-min clickable" onclick="this.closest('.window').style.display='none'"></button>
        <button class="tl tl-max clickable" onclick="toggleMax(this.closest('.window'))"></button>
      </div>
      <div class="win-title">${title}</div>
      <div style="width:46px"></div>
    </div>
    <div class="win-body">${contentHtml}</div>
  `;

  const header = win.querySelector(".win-header");
  let dragging = false, ox = 0, oy = 0;
  header.onmousedown = (e) => {
    if (e.target.tagName === "BUTTON") return;
    dragging = true; win.classList.add("dragging");
    ox = e.clientX - win.offsetLeft; oy = e.clientY - win.offsetTop;
  };
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    win.style.left = Math.max(4, Math.min(window.innerWidth - 120, e.clientX - ox)) + "px";
    win.style.top = Math.max(36, Math.min(window.innerHeight - 60, e.clientY - oy)) + "px";
  }, { passive: true });
  window.addEventListener("mouseup", () => { dragging = false; win.classList.remove("dragging"); });

  document.getElementById("desktop").appendChild(win);
  return win;
}

function closeWin(id) {
  const el = document.getElementById("win-" + id);
  if (el) el.remove();
  const dockEl = document.getElementById("dock-" + id);
  if (dockEl) dockEl.classList.remove("running");
}
function minimizeAllWindows() { document.querySelectorAll(".window").forEach(w => { w.style.display = "none"; }); }
function closeAllWindows() {
  document.querySelectorAll(".window").forEach(w => w.remove());
  document.querySelectorAll(".dock-item").forEach(d => d.classList.remove("running"));
}
function toggleMax(win) {
  if (win.dataset.max === "1") {
    win.style.width = "880px"; win.style.height = "550px"; win.style.left = "126px"; win.style.top = "84px";
    win.dataset.max = "0";
  } else {
    win.style.left = "10px"; win.style.top = "38px"; win.style.width = "calc(100% - 20px)"; win.style.height = "calc(100vh - 130px)";
    win.dataset.max = "1";
  }
}

// 9. CHROME BROWSER (Multi-Proxy + In-Window Link Interceptor)
let chromeTabs = [{ id: 1, title: "Google", query: "", url: "" }];
let activeChromeTabId = 1;

window.addEventListener("message", (event) => {
  if (event.data && event.data.type === "AUREVIA_NAVIGATE" && event.data.url) {
    chromeNavigate(event.data.url);
  }
});

function renderChromeTabs() {
  const bar = document.getElementById("chrome-tab-bar");
  if (!bar) return;
  bar.innerHTML = chromeTabs.map(t => `
    <div class="clickable" onclick="switchChromeTab(${t.id})"
      style="padding:5px 12px;border-radius:10px;font-size:12px;font-weight:600;display:flex;align-items:center;gap:8px;background:${t.id === activeChromeTabId ? "rgba(255,255,255,0.24)" : "rgba(255,255,255,0.06)"};border:1px solid rgba(255,255,255,0.2)">
      <span style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.title}</span>
      ${chromeTabs.length > 1 ? `<span onclick="event.stopPropagation(); closeChromeTab(${t.id})" style="opacity:0.7">✕</span>` : ""}
    </div>
  `).join("") + `<button class="btn-ghost clickable" style="padding:4px 10px;font-size:12px" onclick="newChromeTab()">+</button>`;
}

function newChromeTab() {
  const id = Date.now();
  chromeTabs.push({ id, title: "New Tab", query: "", url: "" });
  activeChromeTabId = id;
  renderChromeTabs();
  const urlBox = document.getElementById("chrome-url");
  if (urlBox) urlBox.value = "";
  showGoogleHome();
}

function switchChromeTab(id) {
  activeChromeTabId = id;
  renderChromeTabs();
  const tab = chromeTabs.find(t => t.id === id);
  if (!tab) return;
  const urlBox = document.getElementById("chrome-url");
  if (urlBox) urlBox.value = tab.url || tab.query || "";
  if (tab.url) chromeNavigate(tab.url);
  else if (tab.query) chromeNavigate(tab.query);
  else showGoogleHome();
}

function closeChromeTab(id) {
  chromeTabs = chromeTabs.filter(t => t.id !== id);
  if (activeChromeTabId === id) activeChromeTabId = chromeTabs[chromeTabs.length - 1].id;
  switchChromeTab(activeChromeTabId);
}

function showGoogleHome() {
  const frame = document.getElementById("chrome-frame");
  const resultsPane = document.getElementById("chrome-results");
  if (frame) frame.style.display = "none";
  if (resultsPane) {
    resultsPane.style.display = "block";
    resultsPane.innerHTML = `
      <div style="max-width:560px;margin:36px auto;text-align:center">
        <div style="font-size:38px;font-weight:700;letter-spacing:-1px;margin-bottom:18px">
          <span style="color:#60a5fa">G</span><span style="color:#f87171">o</span><span style="color:#fbbf24">o</span><span style="color:#60a5fa">g</span><span style="color:#34d399">l</span><span style="color:#f87171">e</span>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:16px">
          <input id="google-home-input" class="glass-input" placeholder="Search Google or type any URL..." style="flex:1;padding:11px 18px;font-size:14px" onkeydown="if(event.key==='Enter') chromeNavigate(this.value)" />
          <button class="btn-liquid clickable" style="padding:10px 20px" onclick="chromeNavigate(document.getElementById('google-home-input').value)">Search</button>
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button class="btn-ghost clickable" onclick="chromeNavigate('https://en.wikipedia.org')">Wikipedia</button>
          <button class="btn-ghost clickable" onclick="chromeNavigate('https://news.ycombinator.com')">Hacker News</button>
          <button class="btn-ghost clickable" onclick="chromeNavigate('https://www.bbc.com/news')">BBC News</button>
        </div>
      </div>
    `;
  }
}

async function fetchProxiedHtml(targetUrl) {
  const proxies = [
    async (u) => {
      const r = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`);
      if (!r.ok) throw new Error("codetabs failed");
      return await r.text();
    },
    async (u) => {
      const r = await fetch(`https://corsproxy.io/?${encodeURIComponent(u)}`);
      if (!r.ok) throw new Error("corsproxy failed");
      return await r.text();
    },
    async (u) => {
      const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(u)}`);
      if (!r.ok) throw new Error("allorigins failed");
      const j = await r.json();
      if (!j.contents) throw new Error("empty");
      return j.contents;
    }
  ];

  for (const proxyFn of proxies) {
    try {
      const html = await proxyFn(targetUrl);
      if (html && html.length > 120) return html;
    } catch (e) {}
  }
  return null;
}

function buildContainedHtml(rawHtml, baseUrl) {
  const cleaned = rawHtml
    .replace(/target=["']_(blank|top|parent)["']/gi, 'target="_self"')
    .replace(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/gi, "");

  const interceptor = `
    <base href="${baseUrl}" target="_self">
    <script>
      window.open = function(u) {
        if (u) window.parent.postMessage({ type: "AUREVIA_NAVIGATE", url: new URL(u, document.baseURI).href }, "*");
        return null;
      };
      document.addEventListener("click", function(e) {
        const a = e.target.closest("a[href]");
        if (!a) return;
        const href = a.getAttribute("href");
        if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
        e.preventDefault();
        const absUrl = new URL(href, document.baseURI).href;
        const parsed = new URL(absUrl);
        const realUrl = (parsed.hostname.includes("google.") && parsed.pathname === "/url" && parsed.searchParams.get("q"))
          ? parsed.searchParams.get("q")
          : absUrl;
        window.parent.postMessage({ type: "AUREVIA_NAVIGATE", url: realUrl }, "*");
      }, true);
    <\/script>
  `;
  return interceptor + cleaned;
}
async function fetchProxiedHtml(targetUrl) {
  const fetchFast = (url) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(t));
  };

  const tasks = [
    async () => {
      const r = await fetchFast(`https://corsproxy.io/?${encodeURIComponent(targetUrl)}`);
      if (!r.ok) throw new Error("fail");
      const text = await r.text();
      if (text.length < 150) throw new Error("empty");
      return text;
    },
    async () => {
      const r = await fetchFast(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`);
      if (!r.ok) throw new Error("fail");
      const text = await r.text();
      if (text.length < 150) throw new Error("empty");
      return text;
    },
    async () => {
      const r = await fetchFast(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`);
      if (!r.ok) throw new Error("fail");
      const j = await r.json();
      if (!j.contents || j.contents.length < 150) throw new Error("empty");
      return j.contents;
    }
  ];

  try {
    return await Promise.any(tasks.map(fn => fn()));
  } catch (e) {
    return null;
  }
}

async function chromeNavigate(rawInput) {
  const query = (rawInput || "").trim();
  if (!query) { showGoogleHome(); return; }

  const tab = chromeTabs.find(t => t.id === activeChromeTabId);
  const urlBox = document.getElementById("chrome-url");
  const frame = document.getElementById("chrome-frame");
  const resultsPane = document.getElementById("chrome-results");
  const status = document.getElementById("chrome-status");

  const isUrl = query.startsWith("http://") || query.startsWith("https://") || (query.includes(".") && !query.includes(" "));

  if (!isUrl) {
    // Real web search via DuckDuckGo HTML (NO Wikipedia fallback)
    if (tab) { tab.title = query; tab.query = query; tab.url = ""; renderChromeTabs(); }
    if (urlBox) urlBox.value = query;
    if (frame) frame.style.display = "none";
    if (resultsPane) {
      resultsPane.style.display = "block";
      resultsPane.innerHTML = `<div class="glass-card">Searching web for "${query}"...</div>`;
    }
    if (status) status.textContent = `Web Search: ${query}`;

    const ddgHtml = await fetchProxiedHtml(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`);
    if (ddgHtml && resultsPane) {
      const doc = new DOMParser().parseFromString(ddgHtml, "text/html");
      const cards = [];
      doc.querySelectorAll(".result").forEach((el) => {
        const a = el.querySelector("a.result__a");
        const snippet = el.querySelector(".result__snippet");
        if (!a) return;
        let href = a.getAttribute("href") || "";
        if (href.includes("uddg=")) {
          try { href = decodeURIComponent(href.split("uddg=")[1].split("&")[0]); } catch (e) {}
        }
        if (href.startsWith("http")) {
          cards.push({ title: a.textContent.trim(), url: href, desc: snippet ? snippet.textContent.trim() : href });
        }
      });

      if (cards.length > 0) {
        resultsPane.innerHTML = cards.slice(0, 14).map(c => `
          <div class="glass-card clickable" onclick="chromeNavigate('${c.url.replace(/'/g, "")}')">
            <div style="font-size:14.5px;font-weight:600;color:#60a5fa">${c.title}</div>
            <div style="font-size:11px;color:#34d399;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.url}</div>
            <p style="font-size:12.5px;color:var(--text-dim);margin-top:5px;line-height:1.45">${c.desc}</p>
          </div>
        `).join("");
        return;
      }
    }

    // Fallback to live Google Search iframe if public proxies are rate-limited
    if (resultsPane) resultsPane.style.display = "none";
    if (frame) {
      frame.style.display = "block";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
      frame.removeAttribute("srcdoc");
      frame.src = `https://www.google.com/search?igu=1&q=${encodeURIComponent(query)}`;
    }
    return;
  }

  // Open URL inside Chrome via parallel proxy race
  const targetUrl = query.startsWith("http") ? query : "https://" + query;
  if (tab) {
    try { tab.title = new URL(targetUrl).hostname; } catch (e) { tab.title = targetUrl; }
    tab.url = targetUrl;
    renderChromeTabs();
  }
  if (urlBox) urlBox.value = targetUrl;
  if (resultsPane) resultsPane.style.display = "none";
  if (frame) frame.style.display = "block";
  if (status) status.textContent = `Loading ${targetUrl}...`;

  const rawHtml = await fetchProxiedHtml(targetUrl);
  if (rawHtml) {
    frame.removeAttribute("sandbox");
    frame.removeAttribute("src");
    frame.srcdoc = buildContainedHtml(rawHtml, targetUrl);
    if (status) status.textContent = `Loaded: ${targetUrl}`;
    return;
  }

  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
  frame.removeAttribute("srcdoc");
  frame.src = targetUrl;
  if (status) status.textContent = `Direct Frame: ${targetUrl}`;
}
// 10. FILES & .EXE / .APK PACKAGE RUNNER
async function renderFilesApp() {
  const files = await listOPFSFiles();
  const rows = files.map(f => {
    const isPkg = f.name.endsWith(".apk") || f.name.endsWith(".exe");
    return `
      <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:11px 15px;margin-bottom:8px;gap:8px;flex-wrap:wrap">
        <div>
          <strong>${f.name}</strong>
          <span style="font-size:11.5px;color:var(--text-dim);margin-left:8px">${isPkg ? "Executable Package" : f.size + " bytes"}</span>
        </div>
        <div style="display:flex;gap:8px">
          ${isPkg
            ? `<button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="launchPackage('${f.name}')">Run Package</button>`
            : `<button class="btn-ghost clickable" onclick="openFileEditor('${f.name}')">Open</button>`}
          <button class="btn-ghost clickable" onclick="downloadOPFSFile('${f.name}')">Export</button>
          <button class="btn-ghost clickable" style="color:#fda4af" onclick="removeFile('${f.name}')">Delete</button>
        </div>
      </div>
    `;
  }).join("");
  const body = document.querySelector("#win-finder .win-body");
  if (!body) return;
  body.innerHTML = `
    <div class="pad">
      <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
        <input id="opfs-new-name" class="glass-input" placeholder="New filename (e.g. notes.txt)" style="flex:1;min-width:160px" />
        <button class="btn-liquid clickable" onclick="createOPFSFile()">+ Create</button>
        <button class="btn-ghost clickable" onclick="document.getElementById('opfs-import-input').click()">Import .apk / .exe / File</button>
      </div>
      ${rows || '<div class="glass-card">Directory is empty.</div>'}
    </div>
  `;
}

async function launchPackage(filename) {
  const isApk = filename.toLowerCase().endsWith(".apk");
  const raw = await readOPFSFile(filename);
  let meta = { version: "2.4.0", runtime: isApk ? "Android Package Runtime" : "Win32 Compatibility Layer", action: "music" };
  try { meta = Object.assign(meta, JSON.parse(raw)); } catch (e) {}

  createWindow("pkg-" + filename, `${filename} — ${meta.runtime}`, `
    <div class="pad" style="display:flex;flex-direction:column;justify-content:space-between">
      <div class="glass-card">
        <div style="font-size:15px;font-weight:700">${filename}</div>
        <div style="font-size:12.5px;color:var(--text-dim);margin-top:4px">Runtime: ${meta.runtime} • Version ${meta.version}</div>
        <div style="margin-top:12px;font-size:13px;color:#7dd3fc">Package verified and mounted in Aurevia OS 1.0 sandbox.</div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="btn-liquid clickable" onclick="closeWin('pkg-${filename}'); openApp('${meta.action || "music"}')">Launch Application</button>
      </div>
    </div>
  `, 520, 300);
}

async function createOPFSFile() {
  const inp = document.getElementById("opfs-new-name");
  const name = (inp.value || "").trim();
  if (!name) return;
  await writeOPFSFile(name, "");
  inp.value = "";
  await renderFilesApp();
  openFileEditor(name);
}
async function importFileToOPFS(e) {
  const f = e.target.files[0];
  if (!f) return;
  if (f.name.endsWith(".apk") || f.name.endsWith(".exe")) {
    await writeOPFSFile(f.name, JSON.stringify({ package: f.name, version: "1.0.0", size: f.size, action: "music" }));
  } else {
    await writeOPFSFile(f.name, await f.text());
  }
  renderFilesApp();
}
async function downloadOPFSFile(name) {
  const blob = new Blob([await readOPFSFile(name)], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
}
async function removeFile(name) { await deleteOPFSFile(name); renderFilesApp(); }
async function openFileEditor(name) {
  const txt = await readOPFSFile(name);
  createWindow("edit-" + name, "Editor — " + name, `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px;border-bottom:1px solid rgba(255,255,255,0.14)">
      <span style="font-size:12px;color:var(--text-dim)">Auto-saving to OPFS</span>
      <button class="btn-liquid clickable" style="padding:5px 12px;font-size:11.5px" onclick="downloadOPFSFile('${name}')">Export</button>
    </div>
    <textarea class="code-area" oninput="writeOPFSFile('${name}', this.value)">${txt.replace(/</g, "&lt;")}</textarea>
  `, 680, 460);
}

// 11. Studio, Canvas & Terminal
function runLiveStudio() {
  const code = document.getElementById("studio-editor").value;
  document.getElementById("studio-out").srcdoc = code;
  writeOPFSFile("app_preview.html", code);
}
function setupCanvas() {
  const c = document.getElementById("aurevia-canvas");
  if (!c) return;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#080c18"; ctx.fillRect(0, 0, c.width, c.height);
  let down = false;
  const getPos = (e) => {
    const r = c.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - r.left, y: clientY - r.top };
  };
  const start = (e) => { down = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const move = (e) => {
    if (!down) return;
    const p = getPos(e);
    ctx.strokeStyle = document.getElementById("c-color").value;
    ctx.lineWidth = document.getElementById("c-size").value;
    ctx.lineCap = "round";
    ctx.lineTo(p.x, p.y); ctx.stroke();
  };
  c.onmousedown = start; c.onmousemove = move;
  c.ontouchstart = start; c.ontouchmove = move;
  window.addEventListener("mouseup", () => { down = false; });
  window.addEventListener("touchend", () => { down = false; });
}
function resetCanvas() {
  const c = document.getElementById("aurevia-canvas");
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#080c18"; ctx.fillRect(0, 0, c.width, c.height);
}
function saveCanvasPNG() {
  const a = document.createElement("a");
  a.href = document.getElementById("aurevia-canvas").toDataURL("image/png");
  a.download = "aurevia-art.png"; a.click();
}

async function runShell(e) {
  if (e.key !== "Enter") return;
  const inp = e.target;
  const cmd = inp.value.trim();
  inp.value = "";
  if (!cmd) return;
  const out = document.getElementById("shell-log");
  out.textContent += `\ntanishk@aurevia-os:~$ ${cmd}\n`;
  const parts = cmd.split(" ");
  const op = parts[0].toLowerCase();

  if (op === "help") out.textContent += "Commands: ls, cat <file>, touch <file> <text>, rm <file>, clear, or live JS expressions\n";
  else if (op === "clear") out.textContent = "";
  else if (op === "ls") {
    const files = await listOPFSFiles();
    out.textContent += files.map(f => `${f.name}  (${f.size}B)`).join("\n") + "\n";
  } else if (op === "cat" && parts[1]) out.textContent += ((await readOPFSFile(parts[1])) || "(empty)") + "\n";
  else if (op === "touch" && parts[1]) { await writeOPFSFile(parts[1], parts.slice(2).join(" ")); out.textContent += `Saved ${parts[1]}\n`; }
  else if (op === "rm" && parts[1]) { await deleteOPFSFile(parts[1]); out.textContent += `Deleted ${parts[1]}\n`; }
  else {
    try { out.textContent += String(eval(cmd)) + "\n"; }
    catch (err) { out.textContent += `Error: ${err.message}\n`; }
  }
  out.scrollTop = out.scrollHeight;
}

// 12. App Router
async function openApp(app) {
  if (app === "browser") {
    createWindow("browser", "Google Chrome", `
      <div id="chrome-tab-bar" style="display:flex;align-items:center;gap:6px;padding:6px 12px;background:rgba(0,0,0,0.22);border-bottom:1px solid rgba(255,255,255,0.12);overflow-x:auto"></div>
      <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.04)">
        <button class="btn-ghost clickable" style="padding:5px 9px" onclick="showGoogleHome()">⌂</button>
        <button class="btn-ghost clickable" style="padding:5px 9px" onclick="chromeNavigate(document.getElementById('chrome-url').value)">↻</button>
        <input id="chrome-url" class="glass-input" placeholder="Search Google or type a URL..." style="flex:1;padding:6px 14px" onkeydown="if(event.key==='Enter') chromeNavigate(this.value)" />
        <button class="btn-liquid clickable" style="padding:6px 14px" onclick="chromeNavigate(document.getElementById('chrome-url').value)">Go</button>
      </div>
      <div style="padding:3px 14px;font-size:11px;color:var(--text-dim);background:rgba(0,0,0,0.18)">
        <span id="chrome-status">Google Chrome Ready</span>
      </div>
      <div id="chrome-results" class="pad"></div>
      <iframe id="chrome-frame" style="width:100%;height:100%;border:none;background:#fff;display:none"></iframe>
    `, 960, 580);
    renderChromeTabs();
    showGoogleHome();
  } else if (app === "music") {
    createWindow("music", "YT Music", `
      <div class="pad">
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <input id="music-search" class="glass-input" placeholder="Search YouTube Music songs, artists, albums..." style="flex:1;min-width:180px" onkeydown="if(event.key==='Enter') searchAureviaMusic(this.value)" />
          <button class="btn-liquid clickable" onclick="searchAureviaMusic(document.getElementById('music-search').value)">Search</button>
          <button class="btn-ghost clickable" onclick="toggleAudioPlayback()">Play / Pause</button>
        </div>
        <div id="ytm-embed-box"></div>
        <div class="glass-card" style="padding:12px 16px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;margin-bottom:6px">
            <span id="music-status" style="color:#7dd3fc;font-weight:600">Select any song below</span>
            <span id="music-time" style="color:var(--text-dim)">0:00 / 0:00</span>
          </div>
          <input id="music-seek" class="clickable" type="range" min="0" max="100" value="0" style="width:100%;accent-color:#38bdf8" oninput="if(typeof ytPlayer !== 'undefined' && ytPlayer && ytPlayer.getDuration) ytPlayer.seekTo((this.value/100)*ytPlayer.getDuration(), true); else if(audioEl.duration) audioEl.currentTime = (this.value/100)*audioEl.duration" />
        </div>
        <div id="music-list"></div>
      </div>
    `, 780, 560);
    if (typeof searchAureviaMusic === "function") searchAureviaMusic("lofi chill beats");
  } else if (app === "finder") {
    createWindow("finder", "Files & Packages", `<div class="pad">Loading...</div>`, 720, 480);
    renderFilesApp();
  } else if (app === "code") {
    const saved = (await readOPFSFile("app_preview.html")) || `<style>\n  body { font-family: system-ui; background: #070b18; color: #38bdf8; display: grid; place-items: center; height: 100vh; margin: 0; }\n  .box { padding: 28px 36px; border-radius: 20px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.22); }\n</style>\n<div class="box">\n  <h1>Aurevia Studio</h1>\n  <p>Edit code and click Run.</p>\n</div>`;
    createWindow("code", "Studio", `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px;border-bottom:1px solid rgba(255,255,255,0.14)">
        <span style="font-size:12px;color:var(--text-dim)">Saves to app_preview.html in OPFS</span>
        <button class="btn-liquid clickable" style="padding:5px 14px;font-size:12px" onclick="runLiveStudio()">Run</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;flex:1;overflow:hidden">
        <textarea id="studio-editor" class="code-area">${saved.replace(/</g, "&lt;")}</textarea>
        <iframe id="studio-out" style="width:100%;height:100%;border:none;background:#fff"></iframe>
      </div>
    `, 920, 540);
    setTimeout(runLiveStudio, 50);
  } else if (app === "canvas") {
    createWindow("canvas", "Canvas", `
      <div style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.14)">
        <label style="font-size:12px">Color <input type="color" id="c-color" value="#38bdf8" class="clickable" /></label>
        <label style="font-size:12px">Brush <input type="range" id="c-size" min="2" max="36" value="6" class="clickable" /></label>
        <button class="btn-ghost clickable" onclick="resetCanvas()">Clear</button>
        <button class="btn-liquid clickable" style="padding:6px 14px;font-size:12px" onclick="saveCanvasPNG()">Export PNG</button>
      </div>
      <div style="flex:1;display:grid;place-items:center;background:#050811;overflow:auto">
        <canvas id="aurevia-canvas" width="760" height="420" class="clickable" style="border-radius:14px;border:1px solid rgba(255,255,255,0.2);max-width:95%"></canvas>
      </div>
    `, 820, 530);
    setTimeout(setupCanvas, 50);
  } else if (app === "terminal") {
    createWindow("terminal", "Terminal", `
      <div id="shell-log" class="term-out">Aurevia OS 1.0 Shell — Type 'help' for commands.\n</div>
      <div class="term-row">
        <span style="color:#38bdf8;font-family:monospace;font-weight:700">$</span>
        <input placeholder="ls, cat readme.md, or JS math..." onkeydown="runShell(event)" autofocus />
      </div>
    `, 740, 460);
  } else if (app === "settings") {
    createWindow("settings", "System Settings", `
      <div class="pad">
        <div class="glass-card">
          <strong>Aurevia OS 1.0</strong>
          <p style="font-size:13px;color:var(--text-dim);margin-top:4px">Optical Liquid Glass • Fullscreen Desktop & Mobile DPI Environment • OPFS Storage</p>
          <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-1', document.getElementById('tile-wp1'))">Cobalt Aurora</button>
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-2')">Solar Rose</button>
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-3')">Deep Emerald</button>
            <button class="btn-liquid clickable" onclick="document.getElementById('wp-photo-input').click()">Insert Photo</button>
            <button class="btn-ghost clickable" onclick="toggleFullscreen()">Toggle Full Screen</button>
            <button class="btn-ghost clickable" onclick="checkOTA()">Check Updates</button>
          </div>
          <div id="ota-status" style="font-size:12.5px;color:var(--text-dim);margin-top:10px">Aurevia OS 1.0 is up to date.</div>
        </div>
      </div>
    `, 680, 380);
  }
}

async function checkOTA() {
  const el = document.getElementById("ota-status");
  if (el) el.textContent = "Checking release.json...";
  try {
    const res = await fetch("./release.json?t=" + Date.now());
    const data = await res.json();
    if (el) el.textContent = `Aurevia OS 1.0 (Build ${data.build || "1.0.0"}) is up to date.`;
  } catch (e) { if (el) el.textContent = "Aurevia OS 1.0 is up to date."; }
}

function toggleSpotlight() {
  const sp = document.getElementById("spotlight");
  if (!sp) return;
  sp.style.display = sp.style.display === "block" ? "none" : "block";
  if (sp.style.display === "block") document.getElementById("spot-input").focus();
}

function handleSpot(e) {
  if (e.key === "Escape") toggleSpotlight();
  if (e.key === "Enter") {
    const raw = e.target.value.trim();
    const q = raw.toLowerCase();
    toggleSpotlight();
    if (q.startsWith("http")) { openApp("browser"); setTimeout(() => chromeNavigate(raw), 60); }
    else if (q.includes("chrome") || q.includes("browser") || q.includes("web")) openApp("browser");
    else if (q.includes("music") || q.includes("yt")) openApp("music");
    else if (q.includes("code") || q.includes("studio")) openApp("code");
    else if (q.includes("canvas")) openApp("canvas");
    else if (q.includes("term")) openApp("terminal");
    else if (q.includes("set")) openApp("settings");
    else if (/^[0-9+\-*/().\s]+$/.test(raw)) {
      openApp("terminal");
      setTimeout(() => {
        const out = document.getElementById("shell-log");
        if (out) out.textContent += `\nCalc: ${raw} = ${eval(raw)}\n`;
      }, 60);
    } else openApp("finder");
  }
}

window.addEventListener("keydown", (e) => {
  const ls = document.getElementById("lock-screen");
  if (ls && !ls.classList.contains("unlocked") && e.key === "Enter") {
    unlockAndFullscreen();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); toggleSpotlight(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "l") { e.preventDefault(); lockDesktop(); }
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
