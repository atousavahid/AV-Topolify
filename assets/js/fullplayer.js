const FullPlayer = (() => {
  const $ = (id) => document.getElementById(id);
  const root = $('fullPlayer');
  const audio = Player.getAudioEl();
  let opts = {};
  let isOpen = false;
  let colorToken = 0;
  let closeTimer = null;
  let opener = null;

  const fmt = (sec) => {
    if (!isFinite(sec) || sec < 0) sec = 0;
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  };
  const paint = (el) => el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
  const full = (t) => (opts.getFull ? opts.getFull(t) : t) || t;

  function syncPlaying() {
    const on = !audio.paused;
    root.classList.toggle('fp-playing', on);
    $('fpPlay').innerHTML = `<i class="fa-solid fa-${on ? 'pause' : 'play'}" aria-hidden="true"></i>`;
    $('fpPlay').setAttribute('aria-label', on ? 'توقف' : 'پخش');
  }

  function syncMode() {
    const sh = Player.isShuffle(), rp = Player.getRepeat();
    $('fpShuffle').classList.toggle('active', sh);
    $('fpShuffle').setAttribute('aria-pressed', String(sh));
    $('fpRepeat').classList.toggle('active', rp !== 'off');
    $('fpRepeat').setAttribute('aria-pressed', String(rp !== 'off'));
    $('fpRepeat').innerHTML = rp === 'one'
      ? '<i class="fa-solid fa-1" aria-hidden="true"></i><i class="fa-solid fa-repeat" aria-hidden="true"></i>'
      : '<i class="fa-solid fa-repeat" aria-hidden="true"></i>';
  }

  function setLiked(liked) {
    const b = $('fpLike');
    b.classList.toggle('liked', !!liked);
    b.setAttribute('aria-pressed', liked ? 'true' : 'false');
    b.innerHTML = `<i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>`;
  }

  function render(track, animate) {
    if (!track) return;
    $('fpTitle').textContent = track.title;
    $('fpArtist').textContent = track.artist;
    $('fpCover').src = track.art || 'assets/img/default-art.svg';
    $('fpCover').alt = 'کاور ' + track.title;
    setLiked(!!full(track).liked);
    const q = Player.getQueue();
    $('fpContext').textContent = q.length ? `${Player.getIndex() + 1} از ${q.length}` : '';
    $('fpSeek').value = 0; paint($('fpSeek'));
    $('fpCur').textContent = fmt(audio.currentTime);
    $('fpDur').textContent = fmt(audio.duration);
    $('fpSpeed').textContent = opts.speedLabel ? opts.speedLabel() : '1×';
    $('fpSong').hidden = !!track.isLocal;
    $('fpShare').hidden = !!track.isLocal;

    const token = ++colorToken;
    Share.loadImage(track.art || 'assets/img/default-art.svg').then((img) => {
      if (!img || token !== colorToken) return;
      const c = Share.dominantColor(img);
      const sat = Math.round(Math.max(0.35, Math.min(0.8, c.s)) * 100);
      const lit = Math.round(Math.max(0.26, Math.min(0.42, c.l)) * 100);
      root.style.setProperty('--fp-color', `hsl(${c.h.toFixed(0)} ${sat}% ${lit}%)`);
      root.querySelector('.fp-bg').style.setProperty('--fp-color', `hsl(${c.h.toFixed(0)} ${sat}% ${lit}%)`);
    });

    if (animate) {
      [$('fpCover'), root.querySelector('.fp-meta')].forEach((el) => {
        el.classList.remove('fp-swap'); void el.offsetWidth; el.classList.add('fp-swap');
      });
    }
  }

  function open() {
    const t = Player.currentTrack();
    if (!t) return false;
    clearTimeout(closeTimer);
    opener = document.activeElement;
    root.hidden = false;
    document.body.classList.add('fp-open');
    isOpen = true;
    render(t, false);
    syncPlaying(); syncMode();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('show')));
    root.tabIndex = -1;
    root.focus({ preventScroll: true });
    return true;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('show');
    root.style.transform = ''; root.style.transition = '';
    document.body.classList.remove('fp-open');
    closeTimer = setTimeout(() => { root.hidden = true; }, 460);
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  function init(o) {
    opts = o || {};
    $('fpClose').addEventListener('click', () => opts.requestClose && opts.requestClose());
    $('fpPlay').addEventListener('click', () => Player.togglePlay());
    $('fpPrev').addEventListener('click', () => Player.prev());
    $('fpNext').addEventListener('click', () => Player.next());
    $('fpShuffle').addEventListener('click', () => Player.toggleShuffle());
    $('fpRepeat').addEventListener('click', () => Player.cycleRepeat());
    $('fpLike').addEventListener('click', () => { const t = Player.currentTrack(); if (t && !t.isLocal) opts.toggleLike(t, $('fpLike')); });
    $('fpSpeed').addEventListener('click', () => { $('fpSpeed').textContent = opts.cycleSpeed(); });
    $('fpSong').addEventListener('click', () => { const t = Player.currentTrack(); if (t) opts.openSong(t); });
    $('fpShare').addEventListener('click', () => { const t = Player.currentTrack(); if (t) Share.open(full(t)); });
    $('fpQueue').addEventListener('click', () => opts.openQueue && opts.openQueue());
    $('fpSeek').addEventListener('input', () => {
      paint($('fpSeek'));
      if (audio.duration) audio.currentTime = ($('fpSeek').value / 100) * audio.duration;
    });

    audio.addEventListener('play', syncPlaying);
    audio.addEventListener('pause', syncPlaying);
    audio.addEventListener('timeupdate', () => {
      if (!isOpen || !audio.duration) return;
      $('fpSeek').value = (audio.currentTime / audio.duration) * 100;
      paint($('fpSeek'));
      $('fpCur').textContent = fmt(audio.currentTime);
    });
    audio.addEventListener('loadedmetadata', () => { $('fpDur').textContent = fmt(audio.duration); });
    audio.addEventListener('durationchange', () => { $('fpDur').textContent = fmt(audio.duration); });
    document.addEventListener('topolify:track', (e) => { if (isOpen) render(e.detail, true); });
    document.addEventListener('topolify:mode', syncMode);
    document.addEventListener('topolify:liked', (e) => {
      const t = Player.currentTrack();
      if (isOpen && t && t.id === e.detail.id) setLiked(e.detail.liked);
    });
    document.addEventListener('keydown', (e) => { if (isOpen && e.key === 'Escape') { e.stopPropagation(); opts.requestClose && opts.requestClose(); } });

    let startY = null, dy = 0;
    root.addEventListener('touchstart', (e) => {
      if (e.target.closest('input, button')) { startY = null; return; }
      startY = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    root.addEventListener('touchmove', (e) => {
      if (startY === null) return;
      dy = Math.max(0, e.touches[0].clientY - startY);
      root.style.transition = 'none';
      root.style.transform = `translateY(${dy}px)`;
    }, { passive: true });
    root.addEventListener('touchend', () => {
      if (startY === null) return;
      root.style.transition = '';
      if (dy > 110 && opts.requestClose) opts.requestClose(); else root.style.transform = '';
      startY = null; dy = 0;
    });
  }

  return { init, open, close, isOpen: () => isOpen };
})();
