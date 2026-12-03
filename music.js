const audioEl = document.getElementById("global-audio");

const PIPED_NODES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi-libre.kavin.rocks",
  "https://api.piped.private.coffee",
  "https://pipedapi.leptons.xyz",
  "https://pipedapi.adminforge.de"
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

function toggleAudioPlayback() {
  if (!audioEl.src) {
    if (typeof openApp === "function") openApp("music");
    return;
  }
  audioEl.paused ? audioEl.play() : audioEl.pause();
}

audioEl.addEventListener("play", () => document.getElementById("di-eq").classList.add("playing"));
audioEl.addEventListener("pause", () => document.getElementById("di-eq").classList.remove("playing"));
audioEl.addEventListener("ended", () => document.getElementById("di-eq").classList.remove("playing"));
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

async function getAudiusNode() {
  try {
    const r = await fetch("https://api.audius.co");
    const j = await r.json();
    if (Array.isArray(j.data) && j.data.length > 0) return j.data[0];
  } catch (e) {}
  return "https://discoveryprovider.audius.co";
}

async function searchAureviaMusic(query = "lofi chill beats") {
  const box = document.getElementById("music-list");
  const status = document.getElementById("music-status");
  if (!box) return;
  box.innerHTML = `<div class="glass-card">Searching ad-free catalog for "${sanitizeStr(query)}"...</div>`;

  // 1. Search YouTube Music metadata via Piped
  for (const node of PIPED_NODES) {
    try {
      const res = await fetch(`${node}/search?q=${encodeURIComponent(query)}&filter=music_songs`);
      if (!res.ok) continue;
      const data = await res.json();
      const items = (data.items || []).filter(i => i.url && i.url.includes("v=")).slice(0, 15);
      if (items.length === 0) continue;

      box.innerHTML = items.map(i => {
        const vid = i.url.split("v=")[1].split("&")[0];
        const title = sanitizeStr(i.title || "Track");
        const artist = sanitizeStr(i.uploaderName || "Artist");
        const thumb = i.thumbnail || "";
        return `
          <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
              <img src="${thumb}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
              <div style="overflow:hidden">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
                <div style="font-size:11.5px;color:var(--text-dim)">${artist} • ${fmtTime(i.duration)}</div>
              </div>
            </div>
            <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playAdFreeTrack('${vid}', '${title}', '${artist}', '${thumb}')">Play</button>
          </div>
        `;
      }).join("");
      if (status) status.textContent = "YT Music • 100% Ad-Free Audio";
      return;
    } catch (e) {}
  }

  // 2. Direct Audius Full-Length Search if Piped is rate-limited
  try {
    const audius = await getAudiusNode();
    const res = await fetch(`${audius}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=AureviaOS`);
    const json = await res.json();
    const tracks = (json.data || []).slice(0, 15);
    if (tracks.length > 0) {
      box.innerHTML = tracks.map(t => {
        const title = sanitizeStr(t.title);
        const artist = sanitizeStr(t.user ? t.user.name : "Artist");
        const thumb = (t.artwork && (t.artwork["150x150"] || t.artwork["480x480"])) || "";
        const stream = `${audius}/v1/tracks/${t.id}/stream?app_name=AureviaOS`;
        return `
          <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
              <img src="${thumb}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
              <div style="overflow:hidden">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
                <div style="font-size:11.5px;color:var(--text-dim)">${artist} • Full Track (${fmtTime(t.duration)})</div>
              </div>
            </div>
            <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playDirectStream('${stream}', '${title}', '${artist}', '${thumb}')">Play</button>
          </div>
        `;
      }).join("");
      if (status) status.textContent = "Ad-Free Full-Length Stream Ready";
    }
  } catch (e) {}
}

async function playAdFreeTrack(videoId, title, artist, thumb) {
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Resolving ad-free audio: ${title}...`;
  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (thumb) document.getElementById("di-cover").src = thumb;

  // 1. Try Piped proxied audio stream (audioStreams with proxyUrl avoids IP-lock 403s)
  for (const node of PIPED_NODES) {
    try {
      const res = await fetch(`${node}/streams/${videoId}`);
      if (!res.ok) continue;
      const data = await res.json();
      const streams = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (streams.length > 0 && streams[0].url) {
        audioEl.src = streams[0].url;
        await audioEl.play();
        if (status) status.textContent = `Playing Ad-Free: ${title} — ${artist}`;
        return;
      }
    } catch (e) {}
  }

  // 2. Match exact track on Audius Full-Length Open Network (Zero ads, zero IP lock)
  try {
    const audius = await getAudiusNode();
    const res = await fetch(`${audius}/v1/tracks/search?query=${encodeURIComponent(title + " " + artist)}&app_name=AureviaOS`);
    const json = await res.json();
    if (json.data && json.data[0]) {
      const track = json.data[0];
      const streamUrl = `${audius}/v1/tracks/${track.id}/stream?app_name=AureviaOS`;
      await playDirectStream(streamUrl, title, artist, thumb);
      return;
    }
  } catch (e) {}

  // 3. Match on iTunes High-Bitrate Audio (Zero ads)
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(title + " " + artist)}&media=music&limit=1`);
    const data = await res.json();
    if (data.results && data.results[0] && data.results[0].previewUrl) {
      await playDirectStream(data.results[0].previewUrl, title, artist, thumb);
      return;
    }
  } catch (e) {}

  if (status) status.textContent = `Stream unavailable on this network for "${title}". Try another track.`;
}

async function playDirectStream(url, title, artist, thumb) {
  const status = document.getElementById("music-status");
  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (thumb) document.getElementById("di-cover").src = thumb;
  audioEl.src = url;
  await audioEl.play();
  if (status) status.textContent = `Playing Ad-Free: ${title} — ${artist}`;
}
