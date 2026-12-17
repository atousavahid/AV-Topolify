const EQ = (() => {
  const BANDS = [60, 170, 350, 1000, 3500, 10000];
  const STORAGE_KEY = 'topolify_eq_v1';
  const PRESETS = {
    flat:   [0, 0, 0, 0, 0, 0],
    bass:   [7, 5, 2, 0, -1, -1],
    treble: [-1, -1, 0, 2, 5, 7],
    vocal:  [-2, -1, 2, 5, 3, -1],
    pop:    [1, 2, 3, 2, 0, 1],
    rock:   [4, 2, -1, -1, 2, 4],
  };

  let ctx = null;
  let filters = [];
  let analyser = null;
  let sourceNode = null;
  let ready = false;
  let audioRef = null;
  let wantAnalyser = false;
  try { wantAnalyser = localStorage.getItem('topolify_visualizer') === '1'; } catch (e) { }
  let gains = loadSaved().gains;
  let presetName = loadSaved().preset;

  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { }
    return { gains: PRESETS.flat.slice(), preset: 'flat' };
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ gains, preset: presetName })); } catch (e) {}
  }

  const needed = () => wantAnalyser || gains.some((g) => g !== 0);

  function resume() {
    if (ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) { } }
  }

  function ensureContext(audioEl) {
    if (audioEl) audioRef = audioEl;
    if (ready) { resume(); return; }
    if (!needed() || !audioRef) return;
    audioEl = audioRef;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      sourceNode = ctx.createMediaElementSource(audioEl);
      filters = BANDS.map((freq, i) => {
        const f = ctx.createBiquadFilter();
        f.type = 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1;
        f.gain.value = gains[i] ?? 0;
        return f;
      });
      analyser = ctx.createAnalyser();
      analyser.fftSize = 64;

      let node = sourceNode;
      filters.forEach((f) => { node.connect(f); node = f; });
      node.connect(analyser);
      analyser.connect(ctx.destination);
      ctx.onstatechange = () => { if (audioRef && !audioRef.paused) setTimeout(resume, 250); };
      ready = true;
    } catch (e) {
      console.warn('Web Audio EQ unavailable', e);
    }
  }

  function setBand(i, value) {
    gains[i] = value;
    presetName = 'custom';
    if (filters[i]) filters[i].gain.value = value;
    else ensureContext();
    save();
  }

  function setPreset(name) {
    if (!PRESETS[name]) return;
    gains = PRESETS[name].slice();
    presetName = name;
    filters.forEach((f, i) => { f.gain.value = gains[i]; });
    if (!ready) ensureContext();
    save();
  }

  function setWantAnalyser(on) {
    wantAnalyser = !!on;
    if (wantAnalyser && !ready) ensureContext();
  }

  document.addEventListener('visibilitychange', () => { if (ready && audioRef && !audioRef.paused) resume(); });

  function reset() { setPreset('flat'); }

  return {
    BANDS,
    PRESETS,
    ensureContext,
    resume,
    setWantAnalyser,
    isActive: () => ready,
    needsGraph: needed,
    setBand,
    setPreset,
    reset,
    getGains: () => gains.slice(),
    getPresetName: () => presetName,
    getAnalyser: () => analyser,
    isReady: () => ready,
  };
})();
