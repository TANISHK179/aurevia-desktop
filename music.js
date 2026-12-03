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

const YTM_SEARCH_ENDPOINTS = [
  { type: "piped", url: "https://api.piped.private.coffee" },
  { type: "piped", url: "https://pipedapi.kavin.rocks" },
  { type: "piped", url: "https://pipedapi.adminforge.de" },
  { type: "inv", url: "https://inv.nadeko.net" },
  { type: "inv", url: "https://iv.ggtyler.dev" }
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
    return (
      ytPlayer &&
      typeof ytPlayer.getIframe === "function" &&
      document.body.contains(ytPlayer.getIframe())
    );
  } catch (e) {
    return false;
  }
}

function toggleAudioPlayback() {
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
  if (audioEl.src) {
    audioEl.paused ? audioEl.play() : audioEl.pause();
  } else {
    openApp("music");
  }
}

audioEl.addEventListener("play", () => document.getElementById("di-eq").classList.add("playing"));
audioEl.addEventListener("pause", () => document.getElementById("di-eq").classList.remove("playing"));

async function searchAureviaMusic(query = "lofi chill beats") {
  const box = document.getElementById("music-list");
  const status = document.getElementById("music-status");
  if (!box) return;
  box.innerHTML = `<div class="glass-card">Searching YouTube Music for "${query}"...</div>`;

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
          title: (i.title || "Track").replace(/['"]/g, ""),
          artist: (i.uploaderName || "Artist").replace(/['"]/g, ""),
          duration: i.duration || 0,
          thumb: i.thumbnail || ""
        })));
        if (status) status.textContent = "YouTube Music Connected";
        return;
      } else {
        const res = await fetch(`${ep.url}/api/v1/search?q=${encodeURIComponent(query + " song")}&type=video`);
        if (!res.ok) continue;
        const items = await res.json();
        if (!Array.isArray(items) || items.length === 0) continue;

        renderYTTracks(items.slice(0, 15).map(i => ({
          id: i.videoId,
          title: (i.title || "Track").replace(/['"]/g, ""),
          artist: (i.author || "Artist").replace(/['"]/g, ""),
          duration: i.lengthSeconds || 0,
          thumb: `https://i.ytimg.com/vi/${i.videoId}/mqdefault.jpg`
        })));
        if (status) status.textContent = "YouTube Music Connected";
        return;
      }
    } catch (e) {}
  }

  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=14`);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      box.innerHTML = data.results.map(t => {
        const title = (t.trackName || "Track").replace(/['"]/g, "");
        const artist = (t.artistName || "Artist").replace(/['"]/g, "");
        const art = t.artworkUrl100 || "";
        return `
          <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
              <img src="${art}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
              <div style="overflow:hidden">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
                <div style="font-size:11.5px;color:var(--text-dim)">${artist}</div>
              </div>
            </div>
            <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playDirectFallback('${t.previewUrl}', '${title}', '${artist}', '${art}')">Play</button>
          </div>
        `;
      }).join("");
      if (status) status.textContent = "Connected (Backup Catalog)";
      return;
    }
  } catch (e) {}

  box.innerHTML = `<div class="glass-card">Unable to reach music servers. Check Wi-Fi and click Search again.</div>`;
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

function playYTTrack(videoId, title, artist, thumb) {
  audioEl.pause();
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Playing: ${title} — ${artist}`;

  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (thumb) document.getElementById("di-cover").src = thumb;
  document.getElementById("di-eq").classList.add("playing");

  const host = document.getElementById("ytm-embed-box");
  if (!host) return;

  // Reuse existing player ONLY if its iframe is still attached in the open window
  if (isYTPlayerAlive() && typeof ytPlayer.loadVideoById === "function") {
    ytPlayer.loadVideoById(videoId);
    ytPlayer.playVideo();
    return;
  }

  // Destroy stale reference and mount a fresh YT.Player instance
  if (ytPlayer && typeof ytPlayer.destroy === "function") {
    try { ytPlayer.destroy(); } catch (e) {}
  }
  ytPlayer = null;
  host.innerHTML = `<div id="yt-player-frame" style="border-radius:16px;overflow:hidden;margin-bottom:12px"></div>`;

  if (ytApiReady && window.YT && window.YT.Player) {
    ytPlayer = new YT.Player("yt-player-frame", {
      height: "170",
      width: "100%",
      videoId: videoId,
      playerVars: { autoplay: 1, controls: 1, modestbranding: 1, rel: 0, origin: location.origin },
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
  } else {
    host.innerHTML = `<iframe width="100%" height="170" style="border-radius:16px;border:none;margin-bottom:12px" src="https://www.youtube.com/embed/${videoId}?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  }
}

function playDirectFallback(url, title, artist, art) {
  if (isYTPlayerAlive()) {
    try { ytPlayer.stopVideo(); } catch (e) {}
  }
  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (art) document.getElementById("di-cover").src = art;
  audioEl.src = url;
  audioEl.play();
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Playing: ${title} — ${artist}`;
}
