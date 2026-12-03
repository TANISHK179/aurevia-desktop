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

// Active 2026 Piped & Invidious instances for ad-free raw audio extraction
const YTM_SEARCH_ENDPOINTS = [
  { type: "piped", url: "https://pipedapi.kavin.rocks" },
  { type: "piped", url: "https://pipedapi-libre.kavin.rocks" },
  { type: "piped", url: "https://api.piped.private.coffee" },
  { type: "piped", url: "https://pipedapi.leptons.xyz" },
  { type: "piped", url: "https://pipedapi.nosebs.ru" },
  { type: "piped", url: "https://api.piped.yt" },
  { type: "piped", url: "https://pipedapi.owo.si" },
  { type: "piped", url: "https://pipedapi.reallyaweso.me" },
  { type: "piped", url: "https://pipedapi.adminforge.de" },
  { type: "inv", url: "https://inv.nadeko.net" },
  { type: "inv", url: "https://invidious.nerdvpn.de" }
];

function fmtTime(sec) {
  const m = Math.floor((sec || 0) / 60);
  const s = Math.floor((sec || 0) % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function toggleIsland() {
  const di = document.getElementById("dynamic-island");
  if (di) di.classList.toggle("expanded");
}

function isYTPlayerAlive() {
  try {
    return Boolean(
      ytPlayer &&
      typeof ytPlayer.getIframe === "function" &&
      document.body.contains(ytPlayer.getIframe())
    );
  } catch (e) {
    return false;
  }
}

function toggleAudioPlayback() {
  if (audioEl.src && !audioEl.paused) {
    audioEl.pause();
    return;
  }
  if (audioEl.src && audioEl.paused && audioEl.currentTime > 0) {
    audioEl.play();
    return;
  }
  if (isYTPlayerAlive()) {
    const state = ytPlayer.getPlayerState();
    if (state === 1) {
      ytPlayer.pauseVideo();
      document.getElementById("di-eq").classList.remove("playing");
    } else {
      ytPlayer.playVideo();
      document.getElementById("di-eq").classList.add("playing");
    }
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

function sanitizeStr(str) {
  return String(str || "").replace(/['"\\<>]/g, "");
}

async function searchAureviaMusic(query = "lofi chill beats") {
  const box = document.getElementById("music-list");
  const status = document.getElementById("music-status");
  if (!box) return;
  box.innerHTML = `<div class="glass-card">Searching ad-free YouTube Music for "${sanitizeStr(query)}"...</div>`;

  for (const ep of YTM_SEARCH_ENDPOINTS) {
    try {
      if (ep.type === "piped") {
        const res = await fetch(`${ep.url}/search?q=${encodeURIComponent(query)}&filter=music_songs`);
        if (!res.ok) continue;
        const data = await res.json();
        const items = (data.items || []).filter(i => i.url && i.url.includes("v=")).slice(0, 15);
        if (items.length === 0) continue;

        renderYTTracks(items.map(i => ({
          id: i.url.split("v=")[1].split("&")[0],
          title: sanitizeStr(i.title || "Track"),
          artist: sanitizeStr(i.uploaderName || "Artist"),
          duration: i.duration || 0,
          thumb: i.thumbnail || ""
        })));
        if (status) status.textContent = "YouTube Music (Ad-Free Direct Audio)";
        return;
      } else {
        const res = await fetch(`${ep.url}/api/v1/search?q=${encodeURIComponent(query + " song")}&type=video`);
        if (!res.ok) continue;
        const items = await res.json();
        if (!Array.isArray(items) || items.length === 0) continue;

        renderYTTracks(items.slice(0, 15).map(i => ({
          id: i.videoId,
          title: sanitizeStr(i.title || "Track"),
          artist: sanitizeStr(i.author || "Artist"),
          duration: i.lengthSeconds || 0,
          thumb: `https://i.ytimg.com/vi/${i.videoId}/mqdefault.jpg`
        })));
        if (status) status.textContent = "YouTube Music (Ad-Free Direct Audio)";
        return;
      }
    } catch (e) {}
  }

  box.innerHTML = `<div class="glass-card">Unable to reach search servers. Check connection and retry.</div>`;
}

function renderYTTracks(tracks) {
  const box = document.getElementById("music-list");
  if (!box) return;
  box.innerHTML = tracks.map(t => `
    <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
      <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
        <img src="${t.thumb}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
        <div style="overflow:hidden">
          <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.title}</div>
          <div style="font-size:11.5px;color:var(--text-dim)">${t.artist} • ${fmtTime(t.duration)}</div>
        </div>
      </div>
      <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playYTTrack('${t.id}', '${t.title}', '${t.artist}', '${t.thumb}')">Play</button>
    </div>
  `).join("");
}

async function playYTTrack(videoId, title, artist, thumb) {
  audioEl.pause();
  audioEl.removeAttribute("src");
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Extracting ad-free audio stream: ${title}...`;

  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (thumb) document.getElementById("di-cover").src = thumb;
  document.getElementById("di-eq").classList.add("playing");

  const host = document.getElementById("ytm-embed-box");

  // 1. Extract pure ad-free audio stream from Piped mirrors (0% ads)
  for (const ep of YTM_SEARCH_ENDPOINTS) {
    try {
      if (ep.type === "piped") {
        const res = await fetch(`${ep.url}/streams/${videoId}`);
        if (!res.ok) continue;
        const data = await res.json();
        const streams = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
        if (streams.length > 0 && streams[0].url) {
          if (ytPlayer && typeof ytPlayer.destroy === "function") {
            try { ytPlayer.destroy(); } catch (e) {}
            ytPlayer = null;
          }
          if (host) host.innerHTML = "";
          audioEl.src = streams[0].url;
          await audioEl.play();
          if (status) status.textContent = `Ad-Free Stream: ${title} — ${artist}`;
          return;
        }
      } else if (ep.type === "inv") {
        // Invidious direct m4a audio proxy endpoint (bypasses video ads completely)
        const invAudioUrl = `${ep.url}/latest_version?id=${videoId}&itag=140&local=true`;
        audioEl.src = invAudioUrl;
        await audioEl.play();
        if (ytPlayer && typeof ytPlayer.destroy === "function") {
          try { ytPlayer.destroy(); } catch (e) {}
          ytPlayer = null;
        }
        if (host) host.innerHTML = "";
        if (status) status.textContent = `Ad-Free Stream: ${title} — ${artist}`;
        return;
      }
    } catch (e) {}
  }

  // 2. Last-resort fallback if all direct audio mirrors are rate-limited
  if (!host) return;
  if (ytPlayer && typeof ytPlayer.destroy === "function") {
    try { ytPlayer.destroy(); } catch (e) {}
  }
  ytPlayer = null;
  host.innerHTML = `<div id="yt-player-frame" style="border-radius:16px;overflow:hidden;margin-bottom:12px"></div>`;

  if (ytApiReady && window.YT && window.YT.Player) {
    ytPlayer = new YT.Player("yt-player-frame", {
      height: "160",
      width: "100%",
      host: "https://www.youtube-nocookie.com",
      videoId: videoId,
      playerVars: { autoplay: 1, controls: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, origin: location.origin },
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
    if (status) status.textContent = `Playing: ${title} — ${artist}`;
  }
}
