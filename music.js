const audioEl = document.getElementById("global-audio");
let synthTimer = null;
let synthCtx = null;

function fmtTime(sec) {
  const m = Math.floor((sec || 0) / 60);
  const s = Math.floor((sec || 0) % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function toggleIsland() {
  document.getElementById("dynamic-island").classList.toggle("expanded");
}

function toggleAudioPlayback() {
  if (synthTimer) {
    stopAmbientSynth();
    return;
  }
  if (!audioEl.src) {
    openApp("music");
    return;
  }
  audioEl.paused ? audioEl.play() : audioEl.pause();
}

audioEl.addEventListener("play", () => {
  stopAmbientSynth();
  document.getElementById("di-eq").classList.add("playing");
});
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

// Dynamically query Audius directory for live healthy nodes
async function getHealthyAudiusNodes() {
  try {
    const res = await fetch("https://api.audius.co");
    const json = await res.json();
    if (Array.isArray(json.data) && json.data.length > 0) {
      return json.data.sort(() => Math.random() - 0.5).slice(0, 5);
    }
  } catch (e) {}
  return ["https://discoveryprovider.audius.co", "https://discoveryprovider2.audius.co"];
}

async function searchAureviaMusic(query = "chill electronic") {
  const box = document.getElementById("music-list");
  const status = document.getElementById("music-status");
  if (!box) return;
  box.innerHTML = `<div class="glass-card">Discovering live streaming nodes for "${query}"...</div>`;

  // 1. Try Dynamic Audius Full-Length Catalog
  const nodes = await getHealthyAudiusNodes();
  for (const node of nodes) {
    try {
      const res = await fetch(`${node}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=AureviaOS`);
      if (!res.ok) continue;
      const json = await res.json();
      const tracks = (json.data || []).slice(0, 14);
      if (tracks.length === 0) continue;

      box.innerHTML = tracks.map((t) => {
        const art = (t.artwork && (t.artwork["150x150"] || t.artwork["480x480"])) || "";
        const title = (t.title || "Track").replace(/['"]/g, "");
        const artist = (t.user ? t.user.name : "Artist").replace(/['"]/g, "");
        return `
          <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
              <img src="${art}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
              <div style="overflow:hidden">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
                <div style="font-size:11.5px;color:var(--text-dim)">${artist} • Full Track (${fmtTime(t.duration)})</div>
              </div>
            </div>
            <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playAudiusTrack('${t.id}', '${title}', '${artist}', '${art}')">Play</button>
          </div>
        `;
      }).join("");
      if (status) status.textContent = "Connected • Full-Length Catalog Ready";
      return;
    } catch (e) {}
  }

  // 2. Fallback to iTunes Search Catalog if Audius is blocked on current network
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=14`);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      box.innerHTML = data.results.map((t) => {
        const title = (t.trackName || "Track").replace(/['"]/g, "");
        const artist = (t.artistName || "Artist").replace(/['"]/g, "");
        const art = t.artworkUrl100 || "";
        return `
          <div class="glass-card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px;overflow:hidden">
              <img src="${art}" style="width:44px;height:44px;border-radius:11px;object-fit:cover;background:#1e293b" />
              <div style="overflow:hidden">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
                <div style="font-size:11.5px;color:var(--text-dim)">${artist} • Direct Stream</div>
              </div>
            </div>
            <button class="btn-liquid clickable" style="padding:6px 14px;font-size:11.5px" onclick="playDirectUrl('${t.previewUrl}', '${title}', '${artist}', '${art}')">Play</button>
          </div>
        `;
      }).join("");
      if (status) status.textContent = "Connected • Fallback Audio Catalog";
      return;
    }
  } catch (e) {}

  box.innerHTML = `<div class="glass-card">Network blocked external APIs. Use <strong>Spatial Focus Radio</strong> above for offline generative audio.</div>`;
}

async function playAudiusTrack(trackId, title, artist, art) {
  const status = document.getElementById("music-status");
  if (status) status.textContent = `Resolving stream for ${title}...`;
  updateDynamicIsland(title, artist, art);

  const nodes = await getHealthyAudiusNodes();
  for (const node of nodes) {
    try {
      const url = `${node}/v1/tracks/${trackId}/stream?app_name=AureviaOS`;
      audioEl.src = url;
      await audioEl.play();
      if (status) status.textContent = `Playing Full Track: ${title} — ${artist}`;
      return;
    } catch (e) {}
  }

  // Fallback to iTunes match by title + artist if stream node refuses connection
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(title + " " + artist)}&media=music&limit=1`);
    const data = await res.json();
    if (data.results && data.results[0] && data.results[0].previewUrl) {
      await playDirectUrl(data.results[0].previewUrl, title, artist, art);
      return;
    }
  } catch (e) {}

  if (status) status.textContent = `Stream unavailable on this network. Starting Spatial Focus Radio...`;
  startAmbientSynth();
}

async function playDirectUrl(url, title, artist, art) {
  const status = document.getElementById("music-status");
  updateDynamicIsland(title, artist, art);
  audioEl.src = url;
  await audioEl.play();
  if (status) status.textContent = `Playing: ${title} — ${artist}`;
}

function updateDynamicIsland(title, artist, art) {
  document.getElementById("di-title").textContent = title;
  document.getElementById("di-artist").textContent = artist;
  if (art) document.getElementById("di-cover").src = art;
}

// Offline Generative Web Audio Spatial Radio (Guaranteed 100% Working)
function startAmbientSynth() {
  audioEl.pause();
  stopAmbientSynth();
  synthCtx = new (window.AudioContext || window.webkitAudioContext)();
  const chords = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
  let step = 0;

  const playChord = () => {
    if (!synthCtx) return;
    const notes = chords[step % chords.length];
    step++;
    notes.forEach((freq) => {
      const osc = synthCtx.createOscillator();
      const gain = synthCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, synthCtx.currentTime);
      gain.gain.setValueAtTime(0.001, synthCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.06, synthCtx.currentTime + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, synthCtx.currentTime + 3.8);
      osc.connect(gain);
      gain.connect(synthCtx.destination);
      osc.start();
      osc.stop(synthCtx.currentTime + 3.9);
    });
  };

  playChord();
  synthTimer = setInterval(playChord, 4000);
  document.getElementById("di-eq").classList.add("playing");
  updateDynamicIsland("Spatial Focus Radio", "Aurevia Generative Audio", "");
  const status = document.getElementById("music-status");
  if (status) status.textContent = "Playing: Aurevia Spatial Focus Radio (Continuous)";
}

function stopAmbientSynth() {
  if (synthTimer) {
    clearInterval(synthTimer);
    synthTimer = null;
  }
  if (synthCtx) {
    synthCtx.close().catch(() => {});
    synthCtx = null;
  }
  document.getElementById("di-eq").classList.remove("playing");
}
