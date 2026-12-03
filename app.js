let zTop = 100;
const OS_VERSION = "1.0.0";

// Shake-to-Enlarge Vector Cursor
const cursorEl = document.getElementById("aurevia-cursor");
let lastX = 0, lastY = 0, lastT = performance.now(), curScale = 1, shrinkTimer = null;
window.addEventListener("mousemove", (e) => {
  const now = performance.now();
  const dt = Math.max(8, now - lastT);
  const speed = Math.hypot(e.clientX - lastX, e.clientY - lastY) / dt;
  lastX = e.clientX;
  lastY = e.clientY;
  lastT = now;

  if (speed > 3.2) {
    curScale = Math.min(2.35, curScale + 0.25);
    clearTimeout(shrinkTimer);
    shrinkTimer = setTimeout(() => {
      curScale = 1;
      cursorEl.style.transform = `translate3d(${lastX}px, ${lastY}px, 0) scale(1)`;
    }, 260);
  }
  const hoverScale = e.target.closest(".clickable, button, input, a, .d-icon, .dock-item, .mb-item, .tl") ? 1.18 : 1;
  cursorEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) scale(${Math.max(curScale, hoverScale)})`;
});

// Boot & Fullscreen Lock Screen
window.addEventListener("load", () => {
  setTimeout(() => { document.getElementById("boot-fill").style.width = "100%"; }, 80);
  setTimeout(() => { document.getElementById("boot-screen").classList.add("hidden"); }, 1200);
});

function unlockAndFullscreen() {
  const ls = document.getElementById("lock-screen");
  if (!ls.classList.contains("unlocked")) {
    ls.classList.add("unlocked");
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
}

function lockDesktop() { document.getElementById("lock-screen").classList.remove("unlocked"); }
function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  else document.exitFullscreen().catch(() => {});
}

// System Menu Bar Dropdowns
function toggleMenu(id, trigger) {
  const target = document.getElementById(id);
  const wasOpen = target.style.display === "block";
  closeMenus();
  if (!wasOpen) {
    target.style.left = Math.max(8, trigger.getBoundingClientRect().left) + "px";
    target.style.display = "block";
    trigger.classList.add("open");
  }
}
function closeMenus() {
  document.querySelectorAll(".sys-dropdown").forEach(d => d.style.display = "none");
  document.querySelectorAll(".mb-item").forEach(m => m.classList.remove("open"));
}

// Clocks
function updateClocks() {
  const now = new Date();
  const hm = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const dStr = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  document.getElementById("menubar-clock").textContent = hm;
  document.getElementById("lock-time").textContent = hm;
  document.getElementById("lock-date").textContent = dStr;
}
updateClocks();
setInterval(updateClocks, 1000);

// Contained Dock Magnification
const dock = document.getElementById("dock");
const dockItems = Array.from(document.querySelectorAll(".dock-item"));
dock.addEventListener("mousemove", (e) => {
  dockItems.forEach((item) => {
    const rect = item.getBoundingClientRect();
    const dist = Math.abs(e.clientX - (rect.left + rect.width / 2));
    const scale = Math.max(1, 1.24 - dist / 160);
    item.style.transform = `translateY(-${(scale - 1) * 24}px) scale(${scale})`;
  });
});
dock.addEventListener("mouseleave", () => dockItems.forEach(i => i.style.transform = "translateY(0) scale(1)"));

// Control Center
function toggleControlCenter() {
  closeMenus();
  const cc = document.getElementById("control-center");
  cc.style.display = cc.style.display === "block" ? "none" : "block";
}
function setDisplayBrightness(val) {
  document.documentElement.style.setProperty("--sys-brightness", val / 100);
  document.getElementById("bright-val").textContent = val + "%";
}
function setMasterVolume(val) {
  audioEl.volume = val / 100;
  document.getElementById("vol-val").textContent = val + "%";
}
function setGlassBlur(px) {
  document.documentElement.style.setProperty("--blur-val", px + "px");
  document.getElementById("blur-val").textContent = px + "px";
}

// Wallpapers & OPFS Storage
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
    await writeOPFSFile("readme.md", "# Aurevia OS 1.0\n\nModular Liquid Glass Desktop OS with OPFS persistence.");
  }
  const mode = await readOPFSFile("wallpaper_mode.sys");
  if (mode === "custom-photo") {
    const url = await readOPFSFile("wallpaper_photo.sys");
    if (url) applyPhotoWallpaper(url);
  } else if (mode && mode.startsWith("wp-")) {
    setWallpaper(mode, document.getElementById("tile-" + mode.replace("-", "")));
  }
})();

// Window Manager
function createWindow(id, title, contentHtml, width = 860, height = 540) {
  const existing = document.getElementById("win-" + id);
  if (existing) { existing.style.display = "flex"; existing.style.zIndex = ++zTop; return existing; }
  const dockEl = document.getElementById("dock-" + id);
  if (dockEl) dockEl.classList.add("running");

  const win = document.createElement("div");
  win.id = "win-" + id;
  win.className = "window liquid-glass";
  win.style.width = width + "px";
  win.style.height = height + "px";
  win.style.left = (130 + (zTop % 5) * 24) + "px";
  win.style.top = (86 + (zTop % 4) * 20) + "px";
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
    win.style.left = Math.max(6, e.clientX - ox) + "px";
    win.style.top = Math.max(38, e.clientY - oy) + "px";
  });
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
function minimizeAllWindows() { document.querySelectorAll(".window").forEach(w => w.style.display = "none"); }
function closeAllWindows() { document.querySelectorAll(".window").forEach(w => w.remove()); document.querySelectorAll(".dock-item").forEach(d => d.classList.remove("running")); }
function toggleMax(win) {
  if (win.dataset.max === "1") {
    win.style.width = "860px"; win.style.height = "540px"; win.style.left = "130px"; win.style.top = "86px";
    win.dataset.max = "0";
  } else {
    win.style.left = "12px"; win.style.top = "40px"; win.style.width = "calc(100% - 24px)"; win.style.height = "calc(100vh - 134px)";
    win.dataset.max = "1";
  }
}

// Browser App
let browserHistory = ["https://en.wikipedia.org/wiki/Main_Page"];
let historyIdx = 0;

async function surfGo(rawInput, mode = "direct") {
  let query = (rawInput || "").trim();
  if (!query) return;
  let targetUrl = query;
  if (!query.startsWith("http://") && !query.startsWith("https://")) {
    if (query.includes(".") && !query.includes(" ")) targetUrl = "https://" + query;
    else targetUrl = "https://en.wikipedia.org/w/index.php?search=" + encodeURIComponent(query);
  }
  const urlBox = document.getElementById("surf-address");
  const frame = document.getElementById("surf-viewport");
  const status = document.getElementById("surf-status");
  if (urlBox) urlBox.value = targetUrl;

  if (browserHistory[historyIdx] !== targetUrl) {
    browserHistory = browserHistory.slice(0, historyIdx + 1);
    browserHistory.push(targetUrl);
    historyIdx = browserHistory.length - 1;
  }

  if (mode === "proxy") {
    if (status) status.textContent = "Loading via Reader Proxy...";
    try {
      const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`);
      const data = await res.json();
      frame.removeAttribute("src");
      frame.srcdoc = `<base href="${targetUrl}">` + (data.contents || "<p>Unable to load page.</p>");
      if (status) status.textContent = "Proxy Mode Active";
    } catch (err) { if (status) status.textContent = "Proxy fetch failed."; }
  } else {
    if (status) status.textContent = "Direct Mode (Click 'Bypass Lock' if a site blocks embedding)";
    frame.removeAttribute("srcdoc");
    frame.src = targetUrl;
  }
}
function surfBack() { if (historyIdx > 0) { historyIdx--; surfGo(browserHistory[historyIdx]); } }
function surfForward() { if (historyIdx < browserHistory.length - 1) { historyIdx++; surfGo(browserHistory[historyIdx]); } }

// Files App
async function renderFilesApp() {
  const files = await listOPFSFiles();
  const rows = files.map(f => `
    <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:11px 15px;margin-bottom:8px">
      <div><strong>${f.name}</strong><span style="font-size:11.5px;color:var(--text-dim);margin-left:10px">${f.size} bytes</span></div>
      <div style="display:flex;gap:8px">
        <button class="btn-ghost clickable" onclick="openFileEditor('${f.name}')">Open</button>
        <button class="btn-ghost clickable" onclick="downloadOPFSFile('${f.name}')">Export</button>
        <button class="btn-ghost clickable" style="color:#fda4af" onclick="removeFile('${f.name}')">Delete</button>
      </div>
    </div>
  `).join("");
  const body = document.querySelector("#win-finder .win-body");
  if (!body) return;
  body.innerHTML = `
    <div class="pad">
      <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
        <input id="opfs-new-name" class="glass-input" placeholder="Filename (e.g. notes.txt)" style="flex:1;min-width:180px" />
        <button class="btn-liquid clickable" onclick="createOPFSFile()">+ Create</button>
        <button class="btn-ghost clickable" onclick="document.getElementById('opfs-import-input').click()">Import File</button>
      </div>
      ${rows || '<div class="glass-card">Directory is empty.</div>'}
    </div>
  `;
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
  await writeOPFSFile(f.name, await f.text());
  renderFilesApp();
}
async function downloadOPFSFile(name) {
  const blob = new Blob([await readOPFSFile(name)], { type: "text/plain;charset=utf-8" });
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

// Studio & Canvas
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
  c.onmousedown = (e) => { down = true; ctx.beginPath(); ctx.moveTo(e.offsetX, e.offsetY); };
  c.onmousemove = (e) => {
    if (!down) return;
    ctx.strokeStyle = document.getElementById("c-color").value;
    ctx.lineWidth = document.getElementById("c-size").value;
    ctx.lineCap = "round";
    ctx.lineTo(e.offsetX, e.offsetY); ctx.stroke();
  };
  window.addEventListener("mouseup", () => { down = false; });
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

// Terminal Shell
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

// App Router
async function openApp(app) {
  if (app === "browser") {
    createWindow("browser", "Aurevia Browser", `
      <div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.04)">
        <button class="btn-ghost clickable" style="padding:5px 10px" onclick="surfBack()">←</button>
        <button class="btn-ghost clickable" style="padding:5px 10px" onclick="surfForward()">→</button>
        <button class="btn-ghost clickable" style="padding:5px 10px" onclick="surfGo(document.getElementById('surf-address').value)">↻</button>
        <input id="surf-address" class="glass-input" value="https://en.wikipedia.org/wiki/Main_Page" style="flex:1;padding:6px 14px" onkeydown="if(event.key==='Enter') surfGo(this.value)" />
        <button class="btn-liquid clickable" style="padding:6px 13px" onclick="surfGo(document.getElementById('surf-address').value)">Go</button>
        <button class="btn-ghost clickable" style="padding:6px 12px" onclick="surfGo(document.getElementById('surf-address').value, 'proxy')">Bypass Lock</button>
      </div>
      <div style="padding:4px 14px;font-size:11px;color:var(--text-dim);background:rgba(0,0,0,0.25);display:flex;justify-content:space-between">
        <span id="surf-status">Direct Mode Ready</span>
        <div style="display:flex;gap:10px">
          <span class="clickable" onclick="surfGo('https://en.wikipedia.org/wiki/Main_Page')">Wikipedia</span>
          <span class="clickable" onclick="surfGo('https://archive.org')">Internet Archive</span>
          <span class="clickable" onclick="surfGo('https://www.openstreetmap.org')">Maps</span>
        </div>
      </div>
      <iframe id="surf-viewport" src="https://en.wikipedia.org/wiki/Main_Page" style="width:100%;height:100%;border:none;background:#fff"></iframe>
    `, 960, 580);
  } else if (app === "music") {
    createWindow("music", "Aurevia Music", `
      <div class="pad">
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <input id="music-search" class="glass-input" placeholder="Search songs, artists, lo-fi, electronic..." style="flex:1;min-width:200px" onkeydown="if(event.key==='Enter') searchAureviaMusic(this.value)" />
          <button class="btn-liquid clickable" onclick="searchAureviaMusic(document.getElementById('music-search').value)">Search</button>
          <button class="btn-ghost clickable" onclick="startAmbientSynth()">Spatial Focus Radio</button>
          <button class="btn-ghost clickable" onclick="toggleAudioPlayback()">Play / Pause</button>
        </div>
        <div class="glass-card" style="padding:12px 16px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;margin-bottom:6px">
            <span id="music-status" style="color:#7dd3fc;font-weight:600">Select any track or start Spatial Focus Radio</span>
            <span id="music-time" style="color:var(--text-dim)">0:00 / 0:00</span>
          </div>
          <input id="music-seek" class="clickable" type="range" min="0" max="100" value="0" style="width:100%;accent-color:#38bdf8" oninput="if(audioEl.duration) audioEl.currentTime = (this.value/100)*audioEl.duration" />
        </div>
        <div id="music-list"></div>
      </div>
    `, 780, 540);
    searchAureviaMusic("chill electronic");
  } else if (app === "finder") {
    createWindow("finder", "Aurevia Files", `<div class="pad">Loading...</div>`, 720, 480);
    renderFilesApp();
  } else if (app === "code") {
    const saved = (await readOPFSFile("app_preview.html")) || `<style>\n  body { font-family: system-ui; background: #070b18; color: #38bdf8; display: grid; place-items: center; height: 100vh; margin: 0; }\n  .box { padding: 28px 36px; border-radius: 20px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.22); }\n</style>\n<div class="box">\n  <h1>Aurevia Studio</h1>\n  <p>Edit code on the left and click Run.</p>\n</div>`;
    createWindow("code", "Aurevia Studio", `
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
    createWindow("canvas", "Aurevia Canvas", `
      <div style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.14)">
        <label style="font-size:12px">Color <input type="color" id="c-color" value="#38bdf8" class="clickable" /></label>
        <label style="font-size:12px">Brush <input type="range" id="c-size" min="2" max="36" value="6" class="clickable" /></label>
        <button class="btn-ghost clickable" onclick="resetCanvas()">Clear</button>
        <button class="btn-liquid clickable" style="padding:6px 14px;font-size:12px" onclick="saveCanvasPNG()">Export PNG</button>
      </div>
      <div style="flex:1;display:grid;place-items:center;background:#050811;overflow:auto">
        <canvas id="aurevia-canvas" width="760" height="420" class="clickable" style="border-radius:14px;border:1px solid rgba(255,255,255,0.2)"></canvas>
      </div>
    `, 820, 530);
    setTimeout(setupCanvas, 50);
  } else if (app === "terminal") {
    createWindow("terminal", "Aurevia Terminal", `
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
          <p style="font-size:13px;color:var(--text-dim);margin-top:4px">Modular 4K Liquid Glass OS • Dynamic Multi-Node Music • Persistent OPFS Storage</p>
          <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-1', document.getElementById('tile-wp1'))">Cobalt Mesh</button>
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-2')">Crimson Dusk</button>
            <button class="btn-liquid clickable" onclick="setWallpaper('wp-3')">Emerald Slate</button>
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
  sp.style.display = sp.style.display === "block" ? "none" : "block";
  if (sp.style.display === "block") document.getElementById("spot-input").focus();
}

function handleSpot(e) {
  if (e.key === "Escape") toggleSpotlight();
  if (e.key === "Enter") {
    const raw = e.target.value.trim();
    const q = raw.toLowerCase();
    toggleSpotlight();
    if (q.startsWith("http")) { openApp("browser"); setTimeout(() => surfGo(raw), 60); }
    else if (q.includes("browser") || q.includes("web")) openApp("browser");
    else if (q.includes("music") || q.includes("song")) openApp("music");
    else if (q.includes("code") || q.includes("studio")) openApp("code");
    else if (q.includes("canvas") || q.includes("paint")) openApp("canvas");
    else if (q.includes("term") || q.includes("shell")) openApp("terminal");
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
  if (!document.getElementById("lock-screen").classList.contains("unlocked") && e.key === "Enter") {
    unlockAndFullscreen();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); toggleSpotlight(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "l") { e.preventDefault(); lockDesktop(); }
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
