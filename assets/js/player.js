const Player = (() => {
  const audio = document.getElementById('audioEl');
  let queue = [];
  let index = -1;
  let shuffleOn = false;
  let repeatMode = 'off';
  let shuffledOrder = [];
  let cacheTimer = null;
  let preempting = false;

  const els = {
    art: document.getElementById('playerArt'),
    title: document.getElementById('playerTitle'),
    artist: document.getElementById('playerArtist'),
    playBtn: document.getElementById('playBtn'),
    seek: document.getElementById('seekBar'),
    current: document.getElementById('currentTime'),
    duration: document.getElementById('durationTime'),
    volume: document.getElementById('volumeBar'),
    shuffleBtn: document.getElementById('shuffleBtn'),
    repeatBtn: document.getElementById('repeatBtn'),
    likeBtn: document.getElementById('playerLikeBtn'),
    cacheStatusBtn: document.getElementById('cacheStatusBtn'),
  };

  let onTrackChange = () => {};
  let onLikeToggle = () => {};
  let onQueueChange = () => {};
  let onPlayThreshold = () => {};
  let thresholdTimer = null;

  const LS = { volume: 'topolify_volume', shuffle: 'topolify_shuffle', repeat: 'topolify_repeat', last: 'topolify_last_v1' };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  };

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function currentTrack() {
    return index >= 0 && index < queue.length ? queue[index] : null;
  }

  function paint(el) {
    const min = Number(el.min) || 0, max = Number(el.max) || 100;
    const pct = ((el.value - min) / (max - min) * 100) + '%';
    el.style.setProperty('--fill', pct);
    if (el === els.seek) { const bar = el.closest('.player-bar'); if (bar) bar.style.setProperty('--seek-fill', pct); }
  }

  let lastSave = 0;
  function saveLast(force) {
    const t = currentTrack();
    if (!t || t.isLocal) return;
    const now = Date.now();
    if (!force && now - lastSave < 3000) return;
    lastSave = now;
    const ids = queue.filter((x) => !x.isLocal).slice(0, 300).map((x) => x.id);
    store.set(LS.last, {
      id: t.id, pos: Math.floor(audio.currentTime || 0), ids,
      index: Math.max(0, ids.indexOf(t.id)), ts: now,
    });
  }

  function readLast() { return store.get(LS.last, null); }

  function playQueue(list, startIndex = 0) {
    queue = list.slice();
    shuffledOrder = shuffleOn ? buildShuffleOrder() : [];
    index = startIndex;
    loadAndPlay();
  }

  function buildShuffleOrder() {
    const order = queue.map((_, i) => i).filter((i) => i !== index);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  function showTrackUI(track) {
    els.art.src = track.art || 'assets/img/default-art.svg';
    els.title.textContent = track.title;
    els.artist.textContent = track.artist;
  }

  function emitTrack(track, restored) {
    onTrackChange(track, { restored: !!restored });
    document.dispatchEvent(new CustomEvent('topolify:track', { detail: track }));
  }

  function loadAndPlay() {
    const track = currentTrack();
    if (!track) return;
    if (typeof EQ !== 'undefined') EQ.ensureContext(audio);
    audio.preload = 'auto';
    audio.src = track.src;
    els.seek.value = 0;
    paint(els.seek);
    audio.load();
    preempting = false;
    audio.play().catch(() => {
      audio.addEventListener('canplay', () => audio.play().catch(() => {}), { once: true });
    });
    showTrackUI(track);
    updatePlayIcon(true);
    updateMediaSession(track);
    emitTrack(track, false);
    onQueueChange();
    scheduleCache(track);
    scheduleThreshold(track);
    saveLast(true);
  }

  function restore(list, startIndex, position) {
    if (!list.length || startIndex < 0 || startIndex >= list.length) return false;
    queue = list.slice();
    index = startIndex;
    shuffledOrder = shuffleOn ? buildShuffleOrder() : [];
    const track = currentTrack();
    audio.preload = 'metadata';
    audio.src = track.src;
    audio.load();
    audio.addEventListener('loadedmetadata', () => {
      if (position > 0 && isFinite(audio.duration)) {
        try { audio.currentTime = Math.min(position, Math.max(0, audio.duration - 1)); } catch (e) { }
        els.seek.value = (audio.currentTime / audio.duration) * 100;
        paint(els.seek);
        els.current.textContent = fmt(audio.currentTime);
      }
    }, { once: true });
    showTrackUI(track);
    updatePlayIcon(false);
    updateMediaSession(track);
    emitTrack(track, true);
    onQueueChange();
    return true;
  }

  function scheduleThreshold(track) {
    clearTimeout(thresholdTimer);
    if (track.isLocal) return;
    thresholdTimer = setTimeout(() => {
      if (currentTrack() && currentTrack().id === track.id && !audio.paused) {
        onPlayThreshold(track);
      }
    }, 10000);
  }

  function playNext(track) {
    if (!queue.length || index < 0) { playQueue([track], 0); return 'started'; }
    const at = index + 1;
    queue.splice(at, 0, track);
    shuffledOrder = shuffledOrder.map((i) => (i >= at ? i + 1 : i));
    if (shuffleOn) shuffledOrder.unshift(at);
    onQueueChange();
    return 'next';
  }

  function addToQueue(track) {
    if (!queue.length || index < 0) { playQueue([track], 0); return 'started'; }
    queue.push(track);
    if (shuffleOn) shuffledOrder.splice(Math.floor(Math.random() * (shuffledOrder.length + 1)), 0, queue.length - 1);
    onQueueChange();
    return 'queued';
  }

  function playAt(i) {
    if (i < 0 || i >= queue.length) return;
    index = i;
    loadAndPlay();
  }

  function scheduleCache(track) {
    clearTimeout(cacheTimer);
    if (track.isLocal) { setCacheIcon(true); return; }
    setCacheIcon(false);
    cacheTimer = setTimeout(async () => {
      await AudioCache.cacheTrack(track.src, { id: track.id, title: track.title, artist: track.artist, art: track.art });
      if (currentTrack() && currentTrack().id === track.id) setCacheIcon(true);
    }, 4000);
  }

  async function setCacheIcon(cached) {
    els.cacheStatusBtn.style.opacity = cached ? '1' : '0.35';
    els.cacheStatusBtn.title = cached ? 'Cached for offline playback' : 'Not cached yet';
  }

  function updatePlayIcon(playing) {
    els.playBtn.innerHTML = playing ? '<i class="fa-solid fa-pause" aria-hidden="true"></i>' : '<i class="fa-solid fa-play" aria-hidden="true"></i>';
    els.playBtn.setAttribute('aria-label', playing ? 'توقف' : 'پخش');
    els.playBtn.title = playing ? 'توقف' : 'پخش';
  }

  const hasMS = 'mediaSession' in navigator;

  function artworkFor(track) {
    const abs = (p) => new URL(p, location.href).href;
    const src = track.art ? abs(track.art) : abs('assets/img/icon-512.png');
    const type = track.art ? (/^blob:/.test(src) ? '' : 'image/jpeg') : 'image/png';
    return [96, 128, 192, 256, 384, 512].map((s) => Object.assign({ src, sizes: `${s}x${s}` }, type ? { type } : {}));
  }

  function updateMediaSession(track) {
    if (!hasMS) return;
    initMediaSession();
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist, album: track.album || 'Topolify', artwork: artworkFor(track),
      });
    } catch (e) { }
  }

  function updatePositionState() {
    if (!hasMS || !navigator.mediaSession.setPositionState) return;
    if (!isFinite(audio.duration) || audio.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: audio.duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(Math.max(0, audio.currentTime), audio.duration),
      });
    } catch (e) { }
  }

  function play() {
    if (!currentTrack()) return;
    if (typeof EQ !== 'undefined') EQ.ensureContext(audio);
    audio.play().catch(() => {});
    updatePlayIcon(true);
  }
  function pause() { audio.pause(); updatePlayIcon(false); }

  function initMediaSession() {
    if (!hasMS) return;
    const set = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, fn); } catch (e) { } };
    set('play', play);
    set('pause', pause);
    set('stop', () => { pause(); audio.currentTime = 0; });
    set('previoustrack', () => prev());
    set('nexttrack', () => next());
    set('seekbackward', null);
    set('seekforward', null);
    set('seekto', (d) => {
      if (!d || typeof d.seekTime !== 'number') return;
      if (d.fastSeek && audio.fastSeek) audio.fastSeek(d.seekTime); else audio.currentTime = d.seekTime;
      updatePositionState();
    });
  }

  function togglePlay() {
    if (!currentTrack()) return;
    if (audio.paused) play(); else pause();
  }

  function nextIndex() {
    if (shuffleOn) {
      if (!shuffledOrder.length) shuffledOrder = buildShuffleOrder();
      return shuffledOrder.shift();
    }
    return (index + 1) % queue.length;
  }

  function next() {
    if (!queue.length) return;
    if (repeatMode === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); return; }
    if (index >= queue.length - 1 && repeatMode === 'off' && !shuffleOn) { updatePlayIcon(false); return; }
    index = nextIndex();
    loadAndPlay();
  }

  function prev() {
    if (!queue.length) return;
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    index = (index - 1 + queue.length) % queue.length;
    loadAndPlay();
  }

  function setLiked(liked) {
    els.likeBtn.classList.toggle('liked', liked);
    els.likeBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
    els.likeBtn.innerHTML = liked ? '<i class="fa-solid fa-heart" aria-hidden="true"></i>' : '<i class="fa-regular fa-heart" aria-hidden="true"></i>';
  }

  function seekBy(deltaSeconds) {
    if (!audio.duration) return;
    audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + deltaSeconds));
  }

  function volumeBy(deltaPct) {
    const next = Math.min(100, Math.max(0, parseFloat(els.volume.value) + deltaPct));
    els.volume.value = next;
    audio.volume = next / 100;
    audio.muted = false;
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.volume === 0) audio.volume = 0.5;
  }

  function applyShuffleUI() {
    els.shuffleBtn.style.color = shuffleOn ? 'var(--accent)' : '';
    els.shuffleBtn.setAttribute('aria-pressed', shuffleOn ? 'true' : 'false');
    els.shuffleBtn.classList.toggle('active', shuffleOn);
  }
  function applyRepeatUI() {
    els.repeatBtn.style.color = repeatMode !== 'off' ? 'var(--accent)' : '';
    els.repeatBtn.classList.toggle('active', repeatMode !== 'off');
    els.repeatBtn.setAttribute('aria-pressed', repeatMode !== 'off' ? 'true' : 'false');
    els.repeatBtn.innerHTML = repeatMode === 'one'
      ? '<i class="fa-solid fa-1" aria-hidden="true"></i><i class="fa-solid fa-repeat" aria-hidden="true"></i>'
      : '<i class="fa-solid fa-repeat" aria-hidden="true"></i>';
  }
  function emitMode() { document.dispatchEvent(new CustomEvent('topolify:mode', { detail: { shuffle: shuffleOn, repeat: repeatMode } })); }

  function toggleShuffle() {
    shuffleOn = !shuffleOn;
    shuffledOrder = shuffleOn ? buildShuffleOrder() : [];
    store.set(LS.shuffle, shuffleOn);
    applyShuffleUI(); emitMode();
  }
  function cycleRepeat() {
    repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    store.set(LS.repeat, repeatMode);
    applyRepeatUI(); emitMode();
  }

  els.playBtn.addEventListener('click', togglePlay);
  document.getElementById('nextBtn').addEventListener('click', next);
  document.getElementById('prevBtn').addEventListener('click', prev);
  els.shuffleBtn.addEventListener('click', toggleShuffle);
  els.repeatBtn.addEventListener('click', cycleRepeat);
  els.likeBtn.addEventListener('click', () => currentTrack() && onLikeToggle(currentTrack()));

  const END_HANDOVER = 0.5;
  function hasNextTrack() {
    return repeatMode === 'one' || repeatMode === 'all' || shuffleOn || index < queue.length - 1;
  }
  function maybeHandover() {
    const d = audio.duration, t = audio.currentTime;
    if (!isFinite(d) || d < 1.5 || audio.paused) return;
    if (d - t > 2) { preempting = false; return; }
    if (preempting || d - t > END_HANDOVER || t < 0.8 || !queue.length || !hasNextTrack()) return;
    preempting = true;
    next();
  }

  audio.addEventListener('timeupdate', () => {
    maybeHandover();
    if (!audio.duration) return;
    els.seek.value = (audio.currentTime / audio.duration) * 100;
    paint(els.seek);
    els.current.textContent = fmt(audio.currentTime);
    saveLast(false);
  });
  audio.addEventListener('loadedmetadata', () => { els.duration.textContent = fmt(audio.duration); updatePositionState(); });
  audio.addEventListener('durationchange', updatePositionState);
  audio.addEventListener('ratechange', updatePositionState);
  audio.addEventListener('seeked', updatePositionState);
  audio.addEventListener('ended', next);
  audio.addEventListener('play', () => {
    updatePlayIcon(true);
    document.body.classList.add('is-playing');
    if (hasMS) navigator.mediaSession.playbackState = 'playing';
    if (typeof EQ !== 'undefined' && EQ.isActive()) EQ.resume();
    updatePositionState();
  });
  audio.addEventListener('pause', () => {
    updatePlayIcon(false);
    document.body.classList.remove('is-playing');
    if (hasMS) navigator.mediaSession.playbackState = 'paused';
    updatePositionState();
    saveLast(true);
  });

  els.seek.addEventListener('input', () => {
    paint(els.seek);
    if (audio.duration) audio.currentTime = (els.seek.value / 100) * audio.duration;
  });
  els.volume.addEventListener('input', () => { audio.volume = els.volume.value / 100; paint(els.volume); });
  audio.addEventListener('volumechange', () => {
    paint(els.volume);
    store.set(LS.volume, { v: Math.round(audio.volume * 100), muted: audio.muted });
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) saveLast(true); });
  window.addEventListener('pagehide', () => saveLast(true));

  const savedVol = store.get(LS.volume, { v: 80, muted: false });
  const vol = Math.min(100, Math.max(0, Number(savedVol.v)));
  audio.volume = (isFinite(vol) ? vol : 80) / 100;
  audio.muted = !!savedVol.muted;
  els.volume.value = isFinite(vol) ? vol : 80;
  shuffleOn = !!store.get(LS.shuffle, false);
  repeatMode = ['off', 'all', 'one'].includes(store.get(LS.repeat, 'off')) ? store.get(LS.repeat, 'off') : 'off';
  applyShuffleUI();
  applyRepeatUI();
  paint(els.volume);
  paint(els.seek);
  updatePlayIcon(false);
  initMediaSession();

  return {
    playQueue,
    playAt,
    playNext,
    addToQueue,
    restore,
    readLast,
    togglePlay,
    play,
    pause,
    next,
    prev,
    seekBy,
    volumeBy,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    currentTrack,
    setLiked,
    isShuffle: () => shuffleOn,
    getRepeat: () => repeatMode,
    getQueue: () => queue.slice(),
    getIndex: () => index,
    getAudioEl: () => audio,
    get isPlaying() { return !audio.paused; },
    set onTrackChange(fn) { onTrackChange = fn; },
    set onLikeToggle(fn) { onLikeToggle = fn; },
    set onQueueChange(fn) { onQueueChange = fn; },
    set onPlayThreshold(fn) { onPlayThreshold = fn; },
  };
})();
