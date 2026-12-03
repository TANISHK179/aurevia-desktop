const audioEl = document.getElementById("global-audio");
let ytPlayer = null;
let ytApiReady = false;
let ytProgressTimer = null;

(function loadYouTubeAPI() {
  if (document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) return;
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
})();

window.onYouTubeIframeAPIReady = function () {
  ytApiReady = true;
};

const PIPED_NODES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi-libre.kavin.rocks",
  "https://api.piped.private.coffee",
  "https://pipedapi.leptons.xyz",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.owo.si"
];

const INV_NODES = [
  "https://inv.nadeko.net",
  "https://iv.ggtyler.dev",
  "https://invidious.nerdvpn.de"
];

function fetchWithTimeout(url, ms = 2800) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(id));
}

function fmtTime(sec) {
  const m = Math.floor((sec || 0) / 60);
  const s = Math.floor((sec || 0) % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function sanitizeStr(str) {
  return String(str || "").replace(/['"\\<>]/g, "");
}

function toggleIsland() {
  const di = document.getElementById("dynamic-island");
  if (di) di.classList.toggle("expanded");
}

function isYTPlayerAlive() {
  try {
    return Boolean(ytPlayer && typeof ytPlayer.getIframe === "function" && document.body.contains(ytPlayer.getIframe()));
  } catch (e) {
    return false;
  }
}

function toggleAudioPlayback() {
  if (audioEl.src) {
    audioEl.paused ? audioEl.play() : audioEl.pause();
    return;
  }
  if (isYTPlayerAlive()) {
    ytPlayer.getPlayerState() === 1 ? ytPlayer.pauseVideo() : ytPlayer.playVideo();
    return;
  }
  if (typeof openApp === "function") openApp("music");
}

audioEl.addEventListener("play", () => document.getElementById("di-eq").classList.add("playing"));
audioEl.addEventListener("pause", () => document.getElementById("di-eq").classList.remove("playing"));
audioEl.addEventListener("timeupdate", () => {
  const seek = document.getElementById("music-seek");
  const lbl = document.getElementById("music-time");
  if (seek && audioEl.duration) {
    seek.value = (audioEl.currentTime / audioEl.duration) * 100;
    if (lbl) lbl.textContent = `${fmtTime(audioEl.currentTime)} / ${fmtTime(audioEl.duration)}`;
  }
});

// Parallel race across all mirrors — returns in ~0.5–2s instead of waiting for dead nodes
async function searchAureviaMusic(query = "lofi chill beats") {
  const box = document.getElementById("music-list");
  const status = document.getElementById("music-status");
  if (!box) return;
  box.innerHTML = `<div class="glass-card">Searching YouTube Music...</div>`;

  const pipedTasks = PIPED_NODES.map(async (node) => {
    const res = await fetchWithTimeout(`${node}/search?q=${encodeURIComponent(query)}&filter=music_songs`, 3000);
    if (!res.ok) throw new Error("bad");
    const data = await res.json();
    const items = (data.items || []).filter(i => i.url && i.url.includes("v=")).slice(0, 15);
    if (!items.length) throw new Error("empty");
    return items.map(i => ({
      id: i.url.split("v=")[1].split("&")[0],
      title: sanitizeStr(i.title || "Track"),
      artist: sanitizeStr(i.uploaderName || "Artist"),
      duration: i.duration || 0,
      thumb: i.thumbnail || ""
    }));
  });

  const invTasks = INV_NODES.map(async (node) => {
    const res = await fetchWithTimeout(`${node}/api/v1/search?q=${encodeURIComponent(query + " song")}&type=video`, 3000);
    if (!res.ok) throw new Error("bad");
    const items = await res.json();
    if (!Array.isArray(items) || !items.length) throw new Error("empty");
    return items.slice(0, 15).map(i => ({
      id: i.videoId,
      title: sanitizeStr(i.title || "Track"),
      artist: sanitizeStr(i.author || "Artist"),
      duration: i.lengthSeconds || 0,
      thumb: `https://i.ytimg.com/vi/${i.videoId}/mqdefault.jpg`
    }));
  });

  try {
    const tracks = await Promise.any([...pipedTasks, ...invTasks]);
    box.innerHTML = tracks.map(t => `
      <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
        <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
          <img src="${t.thumb}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
          <div style="overflow:hidden">
            <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.title}</div>
            <div style="font-size:11.5px;color:var(--text-dim)">${t.artist} • Full (${fmtTime(t.duration)})</div>
          </div>
        </div>
        <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playFullYTTrack('${t.id}', '${t.title}', '${t.artist}', '${t.thumb}')">Play</button>
      </div>
    `).join("");
    if (status) status.textContent = "YouTube Music Ready";
  } catch (e) {
    box.innerHTML = `<div class="glass-card">Search mirrors timed out. Click Search again.</div>`;
  }
}

async function playFullYTTrack(videoId, title, artist, thumb) {
  audioEl.pause();
  audioEl.removeAttribute("src");
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Loading: ${title}...`;

  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (thumb) document.getElementById("di-cover").src = thumb;
  document.getElementById("di-eq").classList.add("playing");

  const host = document.getElementById("ytm-embed-box");

  // 1. Race all Piped nodes in parallel for a direct ad-free audio stream (starts at 0:00)
  try {
    const streamUrl = await Promise.any(PIPED_NODES.map(async (node) => {
      const res = await fetchWithTimeout(`${node}/streams/${videoId}`, 2800);
      if (!res.ok) throw new Error("bad");
      const data = await res.json();
      const streams = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (!streams.length || !streams[0].url) throw new Error("none");
      return streams[0].url;
    }));

    if (ytPlayer && typeof ytPlayer.destroy === "function") {
      try { ytPlayer.destroy(); } catch (e) {}
      ytPlayer = null;
    }
    if (host) host.innerHTML = "";
    audioEl.src = streamUrl;
    audioEl.currentTime = 0;
    await audioEl.play();
    if (status) status.textContent = `Ad-Free Full Track: ${title} — ${artist}`;
    return;
  } catch (e) {}

  // 2. Fallback to full YouTube-nocookie player starting strictly at 0:00 (NO 30s iTunes half-clips)
  if (!host) return;
  if (isYTPlayerAlive() && typeof ytPlayer.loadVideoById === "function") {
    ytPlayer.loadVideoById({ videoId, startSeconds: 0 });
    ytPlayer.playVideo();
    if (status) status.textContent = `Playing Full Track: ${title} — ${artist}`;
    return;
  }

  if (ytPlayer && typeof ytPlayer.destroy === "function") {
    try { ytPlayer.destroy(); } catch (e) {}
  }
  ytPlayer = null;
  host.innerHTML = `<div id="yt-player-frame" style="border-radius:16px;overflow:hidden;margin-bottom:12px"></div>`;

  if (ytApiReady && window.YT && window.YT.Player) {
    ytPlayer = new YT.Player("yt-player-frame", {
      height: "155",
      width: "100%",
      host: "https://www.youtube-nocookie.com",
      videoId: videoId,
      playerVars: { autoplay: 1, start: 0, controls: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: (ev) => ev.target.playVideo(),
        onStateChange: (e) => {
          if (e.data === 1) document.getElementById("di-eq").classList.add("playing");
          if (e.data === 2 || e.data === 0) document.getElementById("di-eq").classList.remove("playing");
        }
      }
    });
    clearInterval(ytProgressTimer);
    ytProgressTimer = setInterval(() => {
      if (isYTPlayerAlive() && typeof ytPlayer.getCurrentTime === "function" && typeof ytPlayer.getDuration === "function") {
        const cur = ytPlayer.getCurrentTime() || 0;
        const dur = ytPlayer.getDuration() || 0;
        const seek = document.getElementById("music-seek");
        const lbl = document.getElementById("music-time");
        if (seek && dur > 0) seek.value = (cur / dur) * 100;
        if (lbl) lbl.textContent = `${fmtTime(cur)} / ${fmtTime(dur)}`;
      }
    }, 500);
    if (status) status.textContent = `Playing Full Track: ${title} — ${artist}`;
  } else {
    host.innerHTML = `<iframe width="100%" height="155" style="border-radius:16px;border:none;margin-bottom:12px" src="https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&start=0&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
    if (status) status.textContent = `Playing Full Track: ${title} — ${artist}`;
  }
}
