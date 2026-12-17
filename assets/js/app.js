(() => {
  const toast = document.getElementById('toast');
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2200);
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  const CSRF = document.querySelector('meta[name="csrf-token"]')?.content || '';
  function apiFetch(url, options = {}) {
    options.headers = Object.assign({}, options.headers, { 'X-CSRF-Token': CSRF });
    return fetch(url, options);
  }

  let allTracks = [];
  let playlists = [];
  let activePlaylistId = null;

  const views = ['home', 'search', 'local', 'liked', 'cache', 'playlist', 'track', 'collection', 'settings'];
  let ignoreHash = false;
  let tracksReady = Promise.resolve();
  let collectionId = null;

  function setHash(h, replace = false) {
    if (location.hash === h) return;
    if (replace) { history.replaceState(null, '', h); return; }
    ignoreHash = true;
    location.hash = h;
  }

  function showView(name, opts = {}) {
    views.forEach((v) => document.getElementById('view-' + v).classList.toggle('d-none', v !== name));
    document.querySelectorAll('.nav-link, .tab-link[data-view]').forEach((l) => {
      const on = l.dataset.view === name;
      l.classList.toggle('active', on);
      if (on) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
    });
    document.querySelectorAll('.playlist-item').forEach((l) => l.classList.remove('active'));
    if (name === 'liked') loadLiked();
    if (name === 'cache') loadCache();
    if (name === 'home') renderHomeDynamic();
    if (!opts.noHash) setHash(name === 'playlist' ? '#/playlist/' + activePlaylistId : name === 'track' ? '#/track/' + trackPageId : name === 'collection' ? '#/collection/' + collectionId : '#/' + name);
    closeSidebar();
  }
  document.querySelectorAll('.nav-link[data-view], .tab-link[data-view]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showView(link.dataset.view);
      if (link.dataset.view === 'search' && link.classList.contains('tab-link')) {
        const header = document.getElementById('contentHeader');
        header.classList.add('open');
        document.getElementById('searchInput').focus();
      }
    });
  });
  document.getElementById('tabLibrary').addEventListener('click', () => openSidebar());

  async function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const name = parts[0] || 'home';
    const arg = parseInt(parts[1], 10);
    if (name !== 'player' && FullPlayer.isOpen()) FullPlayer.close();
    if (name === 'player') {
      if (Player.currentTrack()) { FullPlayer.open(); return; }
      history.replaceState(null, '', '#/home');
      showView('home', { noHash: true });
      return;
    }
    if (name === 'playlist' && arg) return openPlaylist(arg, { noHash: true });
    if (name === 'track' && arg) return openTrackPage(arg, { noHash: true });
    if (name === 'collection' && arg) return openCollection(arg, { noHash: true });
    showView(views.includes(name) && name !== 'playlist' ? name : 'home', { noHash: true });
  }
  window.addEventListener('hashchange', () => {
    if (ignoreHash) { ignoreHash = false; return; }
    route();
  });

  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('show');
    document.body.classList.add('sidebar-open');
  }
  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('show');
    document.body.classList.remove('sidebar-open');
  }
  document.getElementById('sidebarToggle')?.addEventListener('click', openSidebar);
  document.getElementById('sidebarCloseBtn')?.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  const contentHeader = document.getElementById('contentHeader');
  document.getElementById('mobileSearchToggle')?.addEventListener('click', () => {
    contentHeader.classList.toggle('open');
    if (contentHeader.classList.contains('open')) searchInput.focus();
  });

  function trackRowHtml(t, i, inPlaylist = false) {
    const isPlaying = Player.currentTrack() && Player.currentTrack().id === t.id;
    return `
      <div class="track-row ${isPlaying ? 'playing' : ''}" data-id="${t.id}" tabindex="0">
        <span class="row-index"><span class="row-index-num">${i + 1}</span><i class="fa-solid ${isPlaying && Player.isPlaying ? 'fa-volume-high' : 'fa-play'} row-play-icon" aria-hidden="true"></i><span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span></span>
        <div class="row-main">
          <img src="${escapeHtml(t.art || 'assets/img/default-art.svg')}" alt="" loading="lazy">
          <div class="row-text">
            <div class="row-title">${escapeHtml(t.title)}</div>
            <div class="row-artist">${escapeHtml(t.artist)}</div>
          </div>
        </div>
        <span class="row-time" dir="ltr">${t.duration_fmt || ''}</span>
        <div class="row-actions">
          <button class="like-toggle-btn ${t.liked ? 'liked' : ''}" title="پسندیدن" aria-label="پسندیدن ${escapeHtml(t.title)}" aria-pressed="${t.liked ? 'true' : 'false'}" data-id="${t.id}">
            <i class="fa-${t.liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
          </button>
          <button class="add-playlist-btn" title="افزودن به پلی‌لیست" aria-label="افزودن ${escapeHtml(t.title)} به پلی‌لیست" data-id="${t.id}"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
          <button class="share-track-btn" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری ${escapeHtml(t.title)}" data-id="${t.id}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
          <button class="more-track-btn" title="گزینه‌های بیشتر" aria-label="گزینه‌های بیشتر برای ${escapeHtml(t.title)}" aria-haspopup="menu" data-id="${t.id}"><i class="fa-solid fa-ellipsis" aria-hidden="true"></i></button>
          ${inPlaylist ? `<button class="remove-from-playlist-btn" title="حذف از پلی‌لیست" aria-label="حذف ${escapeHtml(t.title)} از پلی‌لیست" data-id="${t.id}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>` : ''}
        </div>
      </div>`;
  }

  function cardHtml(t) {
    const isPlaying = Player.currentTrack() && Player.currentTrack().id === t.id;
    return `
      <div class="track-card ${isPlaying ? 'playing' : ''}" data-id="${t.id}">
        <div class="art-wrap">
          <img src="${escapeHtml(t.art || 'assets/img/default-art.svg')}" alt="" loading="lazy">
          <span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <button class="card-share" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری ${escapeHtml(t.title)}" data-id="${t.id}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
          <button class="card-play" title="پخش" aria-label="پخش ${escapeHtml(t.title)}"><i class="fa-solid ${isPlaying && Player.isPlaying ? 'fa-pause' : 'fa-play'}" aria-hidden="true"></i></button>
        </div>
        <div class="card-title">${escapeHtml(t.title)}</div>
        <div class="card-artist">${escapeHtml(t.artist)}</div>
      </div>`;
  }

  function wireList(container, list) {
    container.querySelectorAll('.track-row').forEach((row) => {
      const id = parseInt(row.dataset.id, 10);
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const idx = list.findIndex((t) => t.id === id);
        Player.playQueue(list, idx);
      });
      row.addEventListener('keydown', (e) => {
        if (e.target === row && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          Player.playQueue(list, list.findIndex((t) => t.id === id));
        }
      });
    });
    container.querySelectorAll('.more-track-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const track = list.find((t) => t.id === parseInt(btn.dataset.id, 10));
        const r = btn.getBoundingClientRect();
        if (track) openTrackMenu(track, r.left, r.bottom + 6, btn.closest('.track-row'));
      });
    });
    container.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('contextmenu', (e) => {
        const track = list.find((t) => t.id === parseInt(row.dataset.id, 10));
        if (!track) return;
        e.preventDefault();
        openTrackMenu(track, e.clientX, e.clientY, row);
      });
    });
    container.querySelectorAll('.share-track-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const track = list.find((t) => t.id === parseInt(btn.dataset.id, 10));
        if (track) Share.open(track);
      });
    });
    container.querySelectorAll('.remove-from-playlist-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await apiFetch('api/playlists.php?action=remove', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playlist_id: activePlaylistId, track_id: parseInt(btn.dataset.id, 10) }),
        });
        showToast('از پلی‌لیست حذف شد');
        openPlaylist(activePlaylistId, { noHash: true });
        loadPlaylists();
      });
    });
    container.querySelectorAll('.like-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id, 10);
        const track = list.find((t) => t.id === id);
        if (track) toggleLike(track, btn);
      });
    });
    container.querySelectorAll('.add-playlist-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id, 10);
        openAddToPlaylistMenu(btn, id);
      });
    });
  }

  function wireCards(container, list) {
    container.querySelectorAll('.track-card').forEach((card) => {
      const id = parseInt(card.dataset.id, 10);
      const play = () => {
        const idx = list.findIndex((t) => t.id === id);
        Player.playQueue(list, idx);
      };
      card.querySelector('.card-play').addEventListener('click', (e) => { e.stopPropagation(); play(); });
      card.addEventListener('contextmenu', (e) => {
        const track = list.find((t) => t.id === id);
        if (!track) return;
        e.preventDefault();
        openTrackMenu(track, e.clientX, e.clientY, card);
      });
      card.querySelector('.card-share').addEventListener('click', (e) => {
        e.stopPropagation();
        const track = list.find((t) => t.id === id);
        if (track) Share.open(track);
      });
      card.addEventListener('click', play);
    });
  }

  function refreshNowPlayingHighlight() {
    const current = Player.currentTrack();
    document.querySelectorAll('.track-row[data-id], .track-card[data-id]').forEach((el) => {
      const isCurrent = current && String(current.id) === el.dataset.id;
      el.classList.toggle('playing', !!isCurrent);
      const icon = el.querySelector('.row-play-icon, .card-play i');
      if (icon) {
        if (el.classList.contains('track-row')) {
          icon.className = 'fa-solid ' + (isCurrent && Player.isPlaying ? 'fa-volume-high' : 'fa-play') + ' row-play-icon';
        } else {
          icon.className = 'fa-solid ' + (isCurrent && Player.isPlaying ? 'fa-pause' : 'fa-play');
        }
      }
    });
  }

  function openAddToPlaylistMenu(anchor, trackId) {
    document.querySelectorAll('.pl-popover').forEach((p) => p.remove());
    const pop = document.createElement('div');
    pop.className = 'pl-popover';
    if (!playlists.length) {
      pop.innerHTML = `<div class="pl-popover-empty">هنوز پلی‌لیستی نساخته‌ای — از نوار کناری یکی بساز.</div>`;
    } else {
      pop.innerHTML = playlists.map((p) => `<button class="pl-pop-item" data-pl="${p.id}">${escapeHtml(p.name)}</button>`).join('');
    }
    document.body.appendChild(pop);
    const rect = anchor.getBoundingClientRect();
    pop.style.top = (window.scrollY + rect.bottom + 4) + 'px';
    const popWidth = 190;
    let left = window.scrollX + rect.left - (popWidth - rect.width);
    left = Math.max(8, Math.min(left, window.scrollX + document.documentElement.clientWidth - popWidth - 8));
    pop.style.left = left + 'px';

    pop.querySelectorAll('.pl-pop-item').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch('api/playlists.php?action=add', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playlist_id: parseInt(btn.dataset.pl, 10), track_id: trackId }),
        });
        showToast('به پلی‌لیست اضافه شد');
        pop.remove();
      });
    });
    setTimeout(() => document.addEventListener('click', function closeOnce(e) {
      if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('click', closeOnce); }
    }), 0);
  }

  function popAnim(el) {
    if (!el) return;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    el.addEventListener('animationend', () => el.classList.remove('pop'), { once: true });
  }

  async function toggleLike(track, btn) {
    const res = await apiFetch('api/like.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track_id: track.id }),
    });
    let data = {};
    try { data = await res.json(); } catch (e) { }
    if (!res.ok || typeof data.liked !== 'boolean') {
      showToast(data.error || 'ثبت پسندیدن ناموفق بود. صفحه را تازه کن و دوباره امتحان کن.');
      return !!track.liked;
    }
    track.liked = data.liked;
    const masterTrack = allTracks.find((t) => t.id === track.id);
    if (masterTrack) masterTrack.liked = data.liked;
    if (btn) {
      btn.classList.toggle('liked', data.liked);
      btn.setAttribute('aria-pressed', data.liked ? 'true' : 'false');
      btn.innerHTML = `<i class="fa-${data.liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>`;
    }
    const current = Player.currentTrack();
    if (current && current.id === track.id) { Player.setLiked(data.liked); popAnim(document.getElementById('playerLikeBtn')); }
    popAnim(btn);
    document.dispatchEvent(new CustomEvent('topolify:liked', { detail: { id: track.id, liked: data.liked } }));
    return data.liked;
  }

  async function loadTracks() {
    const grid = document.getElementById('trackGrid');
    let data;
    try {
      const res = await fetch('api/tracks.php');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.json();
    } catch (err) {
      grid.innerHTML = '<div class="empty-hint"><i class="fa-solid fa-wifi" aria-hidden="true"></i> بارگذاری آهنگ‌ها ممکن نشد. <button class="btn-pill" id="retryTracksBtn">تلاش دوباره</button></div>';
      document.getElementById('retryTracksBtn').addEventListener('click', () => { tracksReady = loadTracks(); });
      return;
    }
    allTracks = data.tracks;
    renderHome();
  }

  async function loadLiked() {
    const res = await fetch('api/like.php');
    const data = await res.json();
    const container = document.getElementById('likedList');
    if (!data.tracks.length) {
      container.innerHTML = '<div class="empty-hint"><i class="fa-regular fa-heart"></i> آهنگ‌هایی که می‌پسندی اینجا نمایش داده می‌شوند.</div>';
      return;
    }
    container.innerHTML = data.tracks.map((t, i) => trackRowHtml(t, i)).join('');
    wireList(container, data.tracks);
  }

  async function loadPlaylists() {
    const res = await fetch('api/playlists.php?action=list');
    const data = await res.json();
    playlists = data.playlists;
    const container = document.getElementById('playlistList');
    container.innerHTML = playlists.map((p) => `
      <a href="#/playlist/${p.id}" class="playlist-item" data-id="${p.id}">${escapeHtml(p.name)} <span class="pl-count">(${p.track_count})</span></a>
    `).join('');
    container.querySelectorAll('.playlist-item').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        openPlaylist(parseInt(link.dataset.id, 10));
      });
    });
  }

  async function openPlaylist(id, opts = {}) {
    const res = await fetch('api/playlists.php?action=tracks&id=' + id);
    if (!res.ok) { showToast('این پلی‌لیست پیدا نشد'); showView('home', { noHash: opts.noHash }); return; }
    const data = await res.json();
    activePlaylistId = id;
    showView('playlist', opts);
    document.querySelectorAll(`.playlist-item[data-id="${id}"]`).forEach((l) => l.classList.add('active'));
    document.getElementById('playlistTitle').textContent = data.playlist.name;
    document.getElementById('playlistMeta').textContent = data.tracks.length + ' آهنگ';
    const container = document.getElementById('playlistTrackList');
    if (!data.tracks.length) {
      container.innerHTML = '<div class="empty-hint">این پلی‌لیست خالی است — از دکمه‌ی + هرجای اپ، آهنگ اضافه کن.</div>';
      return;
    }
    container.innerHTML = data.tracks.map((t, i) => trackRowHtml(t, i, true)).join('');
    wireList(container, data.tracks);
  }

  document.getElementById('playlistRenameBtn').addEventListener('click', async () => {
    const current = document.getElementById('playlistTitle').textContent;
    const name = (prompt('نام جدید پلی‌لیست:', current) || '').trim();
    if (!name || name === current) return;
    await apiFetch('api/playlists.php?action=rename', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playlist_id: activePlaylistId, name }),
    });
    document.getElementById('playlistTitle').textContent = name.slice(0, 60);
    loadPlaylists();
    showToast('نام پلی‌لیست تغییر کرد');
  });
  document.getElementById('playlistDeleteBtn').addEventListener('click', async () => {
    if (!confirm('این پلی‌لیست حذف شود؟ (آهنگ‌ها حذف نمی‌شوند)')) return;
    await apiFetch('api/playlists.php?action=delete', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playlist_id: activePlaylistId }),
    });
    activePlaylistId = null;
    await loadPlaylists();
    showView('home');
    showToast('پلی‌لیست حذف شد');
  });

  async function loadCache() {
    const items = await AudioCache.listCached();
    const total = items.reduce((s, i) => s + i.size, 0);
    document.getElementById('cacheSize').textContent = humanSize(total) + ' استفاده‌شده · ' + items.length + ' آهنگ کش‌شده';
    const container = document.getElementById('cacheList');
    if (!items.length) {
      container.innerHTML = '<div class="empty-hint">هنوز چیزی کش نشده — یک آهنگ پخش کن تا برای پخش بعدی اینجا ذخیره شود.</div>';
      return;
    }
    container.innerHTML = items.map((it, i) => `
      <div class="track-row" data-key="${encodeURIComponent(it.key)}">
        <span class="row-index"><span class="row-index-num">${i + 1}</span></span>
        <div class="row-main">
          <img src="${it.meta.art || 'assets/img/default-art.svg'}" alt="">
          <div class="row-text">
            <div class="row-title">${escapeHtml(it.meta.title || it.key)}</div>
            <div class="row-artist">${escapeHtml(it.meta.artist || '')}</div>
          </div>
        </div>
        <span class="row-time" dir="ltr">${humanSize(it.size)}</span>
        <div class="row-actions">
          <button class="delete-cache-btn" title="حذف از کش"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `).join('');
    container.querySelectorAll('.delete-cache-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const row = btn.closest('.track-row');
        await AudioCache.deleteCached(decodeURIComponent(row.dataset.key));
        loadCache();
      });
    });
  }
  function humanSize(bytes) {
    const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
    let i = 0, v = bytes;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return v.toFixed(1) + ' ' + units[i];
  }
  document.getElementById('clearCacheBtn').addEventListener('click', async () => {
    if (!confirm('همه‌ی آهنگ‌های کش‌شده در این مرورگر پاک شوند؟')) return;
    await AudioCache.clearAll();
    showToast('کش پاک شد');
    loadCache();
  });

  const searchInput = document.getElementById('searchInput');
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (!q) { showView('home'); return; }
    searchTimer = setTimeout(async () => {
      showView('search');
      const res = await fetch('api/tracks.php?q=' + encodeURIComponent(q));
      const data = await res.json();
      const container = document.getElementById('searchResults');
      if (!data.tracks.length) {
        container.innerHTML = `<div class="empty-hint">نتیجه‌ای برای «${escapeHtml(q)}» پیدا نشد.</div>`;
        return;
      }
      container.innerHTML = data.tracks.map((t, i) => trackRowHtml(t, i)).join('');
      wireList(container, data.tracks);
    }, 250);
  });

  const modalBackdrop = document.getElementById('modalBackdrop');
  document.getElementById('createPlaylistBtn').addEventListener('click', () => {
    modalBackdrop.classList.remove('d-none');
    document.getElementById('newPlaylistName').value = '';
    document.getElementById('newPlaylistName').focus();
  });
  document.getElementById('cancelPlaylistBtn').addEventListener('click', () => modalBackdrop.classList.add('d-none'));
  document.getElementById('savePlaylistBtn').addEventListener('click', async () => {
    const name = document.getElementById('newPlaylistName').value.trim();
    if (!name) return;
    await apiFetch('api/playlists.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', name }),
    });
    modalBackdrop.classList.add('d-none');
    showToast('پلی‌لیست ساخته شد');
    loadPlaylists();
  });

  const queuePanel = document.getElementById('queuePanel');
  const queueList = document.getElementById('queueList');
  document.getElementById('queueToggleBtn').addEventListener('click', () => {
    queuePanel.classList.toggle('d-none');
    if (!queuePanel.classList.contains('d-none')) renderQueue();
  });
  document.getElementById('queueCloseBtn').addEventListener('click', () => queuePanel.classList.add('d-none'));

  function renderQueue() {
    const queue = Player.getQueue();
    const idx = Player.getIndex();
    if (!queue.length) {
      queueList.innerHTML = '<div class="empty-hint">چیزی در صف نیست — یک آهنگ پخش کن.</div>';
      return;
    }
    queueList.innerHTML = queue.map((t, i) => `
      <div class="track-row ${i === idx ? 'queue-current' : ''}" data-idx="${i}">
        <span class="row-index"><span class="row-index-num">${i === idx ? '<i class=\"fa-solid fa-volume-high\"></i>' : i + 1}</span><i class="fa-solid fa-play row-play-icon"></i></span>
        <div class="row-main">
          <img src="${t.art || 'assets/img/default-art.svg'}" alt="" loading="lazy">
          <div class="row-text">
            <div class="row-title">${escapeHtml(t.title)}</div>
            <div class="row-artist">${escapeHtml(t.artist)}</div>
          </div>
        </div>
        <span class="row-time"></span>
        <div class="row-actions"></div>
      </div>
    `).join('');
    queueList.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', () => Player.playAt(parseInt(row.dataset.idx, 10)));
    });
  }
  Player.onQueueChange = () => {
    if (!queuePanel.classList.contains('d-none')) renderQueue();
    refreshNowPlayingHighlight();
  };

  const eqBandsEl = document.getElementById('eqBands');
  const eqPresetSelect = document.getElementById('eqPreset');
  const bandLabels = EQ.BANDS.map((f) => f >= 1000 ? (f / 1000) + 'k' : f);
  eqBandsEl.innerHTML = EQ.BANDS.map((freq, i) => `
    <div class="eq-band">
      <span class="eq-band-value" id="eqVal${i}">${EQ.getGains()[i]}</span>
      <input type="range" min="-12" max="12" step="1" value="${EQ.getGains()[i]}" data-band="${i}" id="eqSlider${i}" orient="vertical">
      <span class="eq-band-label" dir="ltr">${bandLabels[i]}</span>
    </div>
  `).join('');
  eqBandsEl.querySelectorAll('input[type="range"]').forEach((slider) => {
    slider.addEventListener('input', () => {
      const i = parseInt(slider.dataset.band, 10);
      EQ.setBand(i, parseFloat(slider.value));
      document.getElementById('eqVal' + i).textContent = slider.value;
      eqPresetSelect.value = 'custom';
    });
  });
  eqPresetSelect.value = EQ.getPresetName();
  eqPresetSelect.addEventListener('change', () => {
    if (eqPresetSelect.value === 'custom') return;
    EQ.setPreset(eqPresetSelect.value);
    EQ.getGains().forEach((v, i) => {
      document.getElementById('eqSlider' + i).value = v;
      document.getElementById('eqVal' + i).textContent = v;
    });
  });
  document.getElementById('eqResetBtn').addEventListener('click', () => {
    EQ.reset();
    eqPresetSelect.value = 'flat';
    EQ.getGains().forEach((v, i) => {
      document.getElementById('eqSlider' + i).value = v;
      document.getElementById('eqVal' + i).textContent = v;
    });
    showToast('اکولایزر به حالت صاف بازگشت');
  });

  const visCanvas = document.getElementById('visualizerCanvas');
  const visToggle = document.getElementById('visualizerToggle');
  const playerArt = document.getElementById('playerArt');
  let visRAF = null;
  visToggle.checked = localStorage.getItem('topolify_visualizer') === '1';
  updateVisualizerVisibility();
  visToggle.addEventListener('change', () => {
    localStorage.setItem('topolify_visualizer', visToggle.checked ? '1' : '0');
    EQ.setWantAnalyser(visToggle.checked);
    updateVisualizerVisibility();
    if (visToggle.checked) showToast('ویژوالایزر روشن شد — در بعضی گوشی‌ها با خاموشی صفحه ممکنه پخش قطع بشه');
  });
  function updateVisualizerVisibility() {
    const on = visToggle.checked;
    visCanvas.classList.toggle('d-none', !on);
    playerArt.style.visibility = on ? 'hidden' : 'visible';
    if (on) startVisualizer(); else stopVisualizer();
  }
  function startVisualizer() {
    if (visRAF) return;
    const ctx2d = visCanvas.getContext('2d');
    const draw = () => {
      visRAF = requestAnimationFrame(draw);
      const analyser = EQ.getAnalyser && EQ.getAnalyser();
      const w = visCanvas.width, h = visCanvas.height;
      ctx2d.clearRect(0, 0, w, h);
      if (!analyser) return;
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const barCount = 12;
      const barWidth = w / barCount;
      for (let i = 0; i < barCount; i++) {
        const v = data[Math.floor(i * data.length / barCount)] / 255;
        const barH = Math.max(2, v * h);
        ctx2d.fillStyle = 'rgba(29,185,84,' + (0.55 + v * 0.45) + ')';
        ctx2d.fillRect(i * barWidth + 1, h - barH, barWidth - 2, barH);
      }
    };
    draw();
  }
  function stopVisualizer() {
    if (visRAF) { cancelAnimationFrame(visRAF); visRAF = null; }
  }

  const sleepSelect = document.getElementById('sleepTimerSelect');
  const sleepStatus = document.getElementById('sleepTimerStatus');
  let sleepTimeout = null;
  let sleepDeadline = null;
  let sleepInterval = null;
  sleepSelect.addEventListener('change', () => {
    clearTimeout(sleepTimeout);
    clearInterval(sleepInterval);
    const minutes = parseInt(sleepSelect.value, 10);
    if (!minutes) { sleepStatus.textContent = ''; return; }
    sleepDeadline = Date.now() + minutes * 60000;
    sleepTimeout = setTimeout(() => {
      const audio = Player.getAudioEl();
      audio.pause();
      showToast('تایمر خواب: پخش متوقف شد');
      sleepSelect.value = '0';
      sleepStatus.textContent = '';
      clearInterval(sleepInterval);
    }, minutes * 60000);
    sleepInterval = setInterval(() => {
      const remain = Math.max(0, Math.round((sleepDeadline - Date.now()) / 60000));
      sleepStatus.textContent = 'تا حدود ' + remain + ' دقیقه‌ی دیگر متوقف می‌شود';
    }, 15000);
    sleepStatus.textContent = 'تا حدود ' + minutes + ' دقیقه‌ی دیگر متوقف می‌شود';
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    if (e.key === 'Escape') { closeSidebar(); queuePanel.classList.add('d-none'); return; }
    if (document.body.classList.contains('share-open') || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((tag === 'button' || tag === 'a') && (e.key === ' ' || e.key === 'Enter')) return;
    switch (e.key) {
      case 's': case 'S': shareCurrent(); break;
      case 'f': case 'F': openFullPlayer(); break;
      case ' ':
        e.preventDefault(); Player.togglePlay(); break;
      case 'ArrowRight': Player.seekBy(5); break;
      case 'ArrowLeft': Player.seekBy(-5); break;
      case 'ArrowUp': e.preventDefault(); Player.volumeBy(5); break;
      case 'ArrowDown': e.preventDefault(); Player.volumeBy(-5); break;
      case 'n': case 'N': Player.next(); break;
      case 'p': case 'P': Player.prev(); break;
      case 'm': case 'M': Player.toggleMute(); break;
      case 'l': case 'L': {
        const t = Player.currentTrack();
        if (t && !t.isLocal) toggleLike(allTracks.find((x) => x.id === t.id) || t, null).then((liked) => Player.setLiked(liked));
        break;
      }
    }
  });

  function shareCurrent() {
    const t = Player.currentTrack();
    if (!t) { showToast('اول یک آهنگ پخش کن'); return; }
    Share.open(allTracks.find((x) => x.id === t.id) || t);
  }
  document.getElementById('playerShareBtn').addEventListener('click', shareCurrent);

  Player.onTrackChange = (track, info = {}) => {
    document.title = track.title + ' — ' + track.artist;
    playerOpenLink.href = track.isLocal ? '#' : '#/track/' + track.id;
    if (!document.getElementById('view-home').classList.contains('d-none')) { renderHeroContinue(); renderQuickPicks(); }
    const prevId = lastPlayingId;
    lastPlayingId = track.id;
    if (!track.isLocal && !info.restored) rememberRecent(track.id);
    if (!track.isLocal && prevId && prevId !== track.id && trackPageId === prevId && !trackView.classList.contains('d-none')) {
      openTrackPage(track.id, { replace: true });
    } else {
      syncNpPlay();
      syncLyrics(true);
    }
    const t = allTracks.find((x) => x.id === track.id);
    Player.setLiked(t ? !!t.liked : false);
    refreshNowPlayingHighlight();
  };
  Player.onLikeToggle = (track) => {
    if (track.isLocal) { showToast('آهنگ‌های دستگاه محلی را نمی‌شود پسندید (روی سرور نیستند).'); return; }
    const t = allTracks.find((x) => x.id === track.id) || track;
    toggleLike(t, null);
  };
  Player.onPlayThreshold = (track) => {
    apiFetch('api/play.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: track.id }),
    }).catch(() => {});
  };

  const audioElForHighlight = document.getElementById('audioEl');
  audioElForHighlight.addEventListener('play', refreshNowPlayingHighlight);
  audioElForHighlight.addEventListener('pause', refreshNowPlayingHighlight);

  const trackView = document.getElementById('view-track');
  const audioEl = Player.getAudioEl();
  let trackPageId = null;
  let lyricsState = null;
  let lastPlayingId = null;

  const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  let speed = parseFloat(localStorage.getItem('topolify_speed'));
  if (!SPEEDS.includes(speed)) speed = 1;
  function applySpeed() { audioEl.defaultPlaybackRate = speed; audioEl.playbackRate = speed; }
  applySpeed();
  const speedLabel = () => (speed === 1 ? '1×' : speed + '×');
  function cycleSpeed() {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    localStorage.setItem('topolify_speed', String(speed));
    applySpeed();
    document.querySelectorAll('#npSpeed, #fpSpeed').forEach((b) => { b.textContent = speedLabel(); });
    showToast('سرعت پخش: ' + speedLabel());
    return speedLabel();
  }

  function parseLyrics(raw) {
    const lines = String(raw || '').replace(/\r/g, '').split('\n');
    const timed = [];
    const re = /^\s*((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+)\s*(.*)$/;
    for (const ln of lines) {
      const m = ln.match(re);
      if (!m) continue;
      for (const stamp of m[1].match(/\[[^\]]+\]/g)) {
        const [mm, rest] = stamp.slice(1, -1).split(':');
        timed.push({ t: parseInt(mm, 10) * 60 + parseFloat(rest.replace(':', '.')), text: m[2].trim() });
      }
    }
    if (timed.length >= 2) return { synced: true, lines: timed.sort((a, b) => a.t - b.t) };
    return { synced: false, lines: lines.filter((l) => !/^\s*\[[a-z]{2,}:[^\]]*\]\s*$/i.test(l)).map((text) => ({ text })) };
  }

  async function openTrackPage(id, opts = {}) {
    await tracksReady;
    const t = allTracks.find((x) => x.id === id);
    if (!t) { showToast('این آهنگ دیگر در دسترس نیست'); showView('home', { noHash: opts.noHash }); return; }
    trackPageId = id;
    renderTrackPage(t);
    if (opts.replace) setHash('#/track/' + id, true);
    showView('track', { noHash: opts.noHash || opts.replace });
    window.scrollTo(0, 0);
    const main = document.getElementById('mainContent');
    if (main) main.scrollTop = 0;
  }

  function renderTrackPage(t) {
    const art = escapeHtml(t.art || 'assets/img/default-art.svg');
    const meta = [t.album ? escapeHtml(t.album) : '', t.duration ? `<span dir="ltr">${t.duration_fmt}</span>` : '', t.plays ? `${t.plays} بار پخش` : '']
      .filter(Boolean).join(' · ');
    trackView.innerHTML = `
      <div class="np-hero">
        <img class="np-cover" src="${art}" alt="کاور ${escapeHtml(t.title)}">
        <div class="np-info">
          <span class="np-eyebrow">آهنگ</span>
          <h1 class="np-title">${escapeHtml(t.title)}</h1>
          <div class="np-sub"><span class="np-artist">${escapeHtml(t.artist)}</span>${meta ? ' · ' + meta : ''}</div>
          <div class="np-actions">
            <button type="button" class="np-play" id="npPlay" aria-label="پخش"><i class="fa-solid fa-play" aria-hidden="true"></i></button>
            <button type="button" class="np-icon ${t.liked ? 'liked' : ''}" id="npLike" title="پسندیدن" aria-label="پسندیدن" aria-pressed="${t.liked ? 'true' : 'false'}"><i class="fa-${t.liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i></button>
            <button type="button" class="np-icon" id="npAdd" title="افزودن به پلی‌لیست" aria-label="افزودن به پلی‌لیست"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
            <button type="button" class="np-icon" id="npShare" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
            <button type="button" class="np-chip" id="npSpeed" title="سرعت پخش" aria-label="سرعت پخش">${speedLabel()}</button>
          </div>
        </div>
      </div>
      <div class="np-body">
        <section><h2 id="npLyricsTitle">متن ترانه</h2><div class="np-lyrics-box" id="npLyrics" tabindex="0"><p class="np-empty">در حال بارگذاری…</p></div></section>
        <section id="npMoreSection"><h2 id="npMoreTitle"></h2><div id="npMoreList" class="track-list"></div></section>
      </div>`;
    const $ = (sel) => trackView.querySelector(sel);

    Share.loadImage(t.art || 'assets/img/default-art.svg').then((img) => {
      if (!img || trackPageId !== t.id) return;
      const c = Share.dominantColor(img);
      const sat = Math.round(Math.max(0.35, Math.min(0.75, c.s)) * 100);
      const lit = Math.round(Math.max(0.28, Math.min(0.42, c.l)) * 100);
      $('.np-hero').style.setProperty('--np-color', `hsl(${c.h.toFixed(0)} ${sat}% ${lit}%)`);
    });

    $('#npPlay').addEventListener('click', () => {
      const cur = Player.currentTrack();
      if (cur && cur.id === t.id) Player.togglePlay();
      else Player.playQueue(allTracks, allTracks.findIndex((x) => x.id === t.id));
    });
    $('#npLike').addEventListener('click', (e) => toggleLike(t, e.currentTarget));
    $('#npAdd').addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylistMenu(e.currentTarget, t.id); });
    $('#npShare').addEventListener('click', () => Share.open(t));
    $('#npSpeed').addEventListener('click', () => cycleSpeed());

    const same = allTracks.filter((x) => x.artist === t.artist && x.id !== t.id);
    const more = same.length ? same : allTracks.filter((x) => x.id !== t.id).slice(0, 8);
    $('#npMoreSection').classList.toggle('d-none', !more.length);
    $('#npMoreTitle').textContent = same.length ? 'آهنگ‌های بیشتر از ' + t.artist : 'آهنگ‌های دیگر';
    $('#npMoreList').innerHTML = more.map((x, i) => trackRowHtml(x, i)).join('');
    wireList($('#npMoreList'), more);

    lyricsState = null;
    fetch('api/lyrics.php?id=' + t.id).then((r) => r.json()).then((d) => {
      if (trackPageId === t.id) renderLyrics($('#npLyrics'), d.lyrics || '', t);
    }).catch(() => {
      if (trackPageId === t.id) $('#npLyrics').innerHTML = '<p class="np-empty">بارگذاری متن ترانه ممکن نشد.</p>';
    });
    syncNpPlay();
  }

  function renderLyrics(box, raw, t) {
    if (!raw.trim()) { box.innerHTML = '<p class="np-empty">متن ترانه‌ای برای این آهنگ ثبت نشده است.</p>'; return; }
    const p = parseLyrics(raw);
    if (!p.synced) { box.innerHTML = `<p class="np-plain">${escapeHtml(p.lines.map((l) => l.text).join('\n'))}</p>`; return; }
    document.getElementById('npLyricsTitle').insertAdjacentHTML('beforeend', '<span class="np-badge">همگام با آهنگ</span>');
    box.classList.add('np-synced');
    box.innerHTML = p.lines.map((l, i) => `<p class="np-line" data-i="${i}">${escapeHtml(l.text) || '♪'}</p>`).join('');
    lyricsState = { id: t.id, lines: p.lines, nodes: [...box.children], active: -1, box };
    box.addEventListener('click', (e) => {
      const el = e.target.closest('.np-line');
      if (el) seekToLyric(t, p.lines[parseInt(el.dataset.i, 10)].t);
    });
    syncLyrics(true);
  }

  function seekToLyric(t, sec) {
    const cur = Player.currentTrack();
    if (cur && cur.id === t.id) {
      audioEl.currentTime = sec;
      if (audioEl.paused) Player.togglePlay();
      return;
    }
    Player.playQueue(allTracks, allTracks.findIndex((x) => x.id === t.id));
    audioEl.addEventListener('loadedmetadata', () => { audioEl.currentTime = sec; }, { once: true });
  }

  function syncLyrics(force) {
    const L = lyricsState;
    if (!L) return;
    const cur = Player.currentTrack();
    if (!cur || cur.id !== L.id) {
      if (L.active !== -1) { L.nodes.forEach((n) => n.classList.remove('active')); L.active = -1; }
      return;
    }
    let idx = -1;
    for (let i = 0; i < L.lines.length; i++) { if (L.lines[i].t <= audioEl.currentTime + 0.15) idx = i; else break; }
    if (idx === L.active && !force) return;
    L.active = idx;
    L.nodes.forEach((n, i) => n.classList.toggle('active', i === idx));
    if (idx >= 0 && !trackView.classList.contains('d-none')) {
      const n = L.nodes[idx];
      const top = n.offsetTop - L.box.clientHeight / 2 + n.clientHeight / 2;
      if (L.box.scrollTo) L.box.scrollTo({ top, behavior: 'smooth' }); else L.box.scrollTop = top;
    }
  }
  audioEl.addEventListener('timeupdate', () => syncLyrics(false));

  function syncNpPlay() {
    const btn = document.getElementById('npPlay');
    if (!btn) return;
    const cur = Player.currentTrack();
    const on = !!cur && cur.id === trackPageId && !audioEl.paused;
    btn.innerHTML = `<i class="fa-solid fa-${on ? 'pause' : 'play'}" aria-hidden="true"></i>`;
    btn.setAttribute('aria-label', on ? 'توقف' : 'پخش');
  }
  audioEl.addEventListener('play', syncNpPlay);
  audioEl.addEventListener('pause', syncNpPlay);

  const playerOpenLink = document.getElementById('playerOpenTrack');
  playerOpenLink.addEventListener('click', (e) => {
    e.preventDefault();
    const t = Player.currentTrack();
    if (!t) { showToast('اول یک آهنگ پخش کن'); return; }
    if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) { openFullPlayer(); return; }
    if (t.isLocal) { showToast('صفحه‌ی آهنگ فقط برای آهنگ‌های کتابخانه‌ی سرور است'); return; }
    openTrackPage(t.id);
  });

  const RECENT_KEY = 'topolify_recent';
  function readRecent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } }
  function rememberRecent(id) {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 12))); } catch (e) { }
  }


  let homeSort = localStorage.getItem('topolify_sort') || 'new';
  if (!['new', 'plays', 'az', 'artist'].includes(homeSort)) homeSort = 'new';

  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? '🌙 شب بخیر' : h < 11 ? '☀️ صبح بخیر' : h < 14 ? '🌤️ ظهر بخیر' : h < 18 ? '🌇 عصر بخیر' : '🌙 شب بخیر';
  }

  function sortedTracks() {
    const l = allTracks.slice();
    if (homeSort === 'az') l.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else if (homeSort === 'artist') l.sort((a, b) => a.artist.localeCompare(b.artist, 'fa') || a.title.localeCompare(b.title, 'fa'));
    else if (homeSort === 'plays') l.sort((a, b) => (b.plays || 0) - (a.plays || 0) || b.id - a.id);
    return l;
  }

  function renderAllGrid() {
    const grid = document.getElementById('trackGrid');
    document.querySelectorAll('#sortChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.sort === homeSort));
    document.getElementById('trackCount').textContent = allTracks.length ? allTracks.length : '';
    if (!allTracks.length) {
      grid.innerHTML = '<div class="empty-hint"><i class="fa-solid fa-compact-disc"></i> هنوز آهنگی پیدا نشد. فایل صوتی را در پوشه‌ی <code>/music</code> بگذار یا از پنل مدیریت آپلود کن.</div>';
      return;
    }
    const list = sortedTracks();
    grid.innerHTML = list.map(cardHtml).join('');
    wireCards(grid, list);
  }

  document.querySelectorAll('#sortChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      homeSort = chip.dataset.sort;
      localStorage.setItem('topolify_sort', homeSort);
      renderAllGrid();
    });
  });

  function fillRail(sectionId, railId, list) {
    const sec = document.getElementById(sectionId), rail = document.getElementById(railId);
    sec.classList.toggle('d-none', !list.length);
    rail.innerHTML = list.map(cardHtml).join('');
    wireCards(rail, list);
  }

  function renderRecent() {
    fillRail('recentSection', 'recentGrid', readRecent().map((id) => allTracks.find((t) => t.id === id)).filter(Boolean).slice(0, 10));
  }

  function renderQuickPicks() {
    const sec = document.getElementById('quickSection'), grid = document.getElementById('quickGrid');
    const seen = new Set(), picks = [];
    const add = (t) => { if (t && !seen.has(t.id) && picks.length < 6) { seen.add(t.id); picks.push(t); } };
    readRecent().forEach((id) => add(allTracks.find((t) => t.id === id)));
    allTracks.filter((t) => t.liked).forEach(add);
    allTracks.slice().sort((a, b) => (b.plays || 0) - (a.plays || 0)).forEach(add);
    sec.classList.toggle('d-none', picks.length < 4);
    if (picks.length < 4) return;
    grid.innerHTML = picks.map((t) => `
      <button type="button" class="quick-tile ${Player.currentTrack() && Player.currentTrack().id === t.id ? 'playing' : ''}" data-id="${t.id}">
        <img src="${escapeHtml(t.art || 'assets/img/default-art.svg')}" alt="" loading="lazy">
        <span class="qt-title">${escapeHtml(t.title)}</span>
        <span class="qt-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span>
      </button>`).join('');
    grid.querySelectorAll('.quick-tile').forEach((b) => b.addEventListener('click', () => {
      const idx = picks.findIndex((t) => t.id === parseInt(b.dataset.id, 10));
      Player.playQueue(picks, idx);
    }));
  }

  function renderHeroContinue() {
    const btn = document.getElementById('heroContinue');
    const cur = Player.currentTrack();
    const last = Player.readLast();
    const t = (cur && !cur.isLocal) ? allTracks.find((x) => x.id === cur.id) : (last && allTracks.find((x) => x.id === last.id));
    btn.classList.toggle('d-none', !t);
    if (!t) return;
    document.getElementById('heroContinueArt').src = t.art || 'assets/img/default-art.svg';
    document.getElementById('heroContinueTitle').textContent = t.title;
    document.getElementById('heroContinueArtist').textContent = t.artist;
    btn.dataset.id = t.id;
  }

  document.getElementById('heroContinue').addEventListener('click', () => {
    const id = parseInt(document.getElementById('heroContinue').dataset.id, 10);
    const cur = Player.currentTrack();
    if (cur && cur.id === id) { Player.togglePlay(); return; }
    const idx = allTracks.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const last = Player.readLast();
    if (last && last.id === id && last.pos > 0) {
      Player.restore(allTracks, idx, last.pos);
      Player.play();
    } else {
      Player.playQueue(allTracks, idx);
    }
  });
  document.getElementById('heroPlayAll').addEventListener('click', () => {
    if (!allTracks.length) return;
    if (Player.isShuffle()) Player.toggleShuffle();
    Player.playQueue(sortedTracks(), 0);
  });
  document.getElementById('heroShuffle').addEventListener('click', () => {
    if (!allTracks.length) return;
    if (!Player.isShuffle()) Player.toggleShuffle();
    Player.playQueue(allTracks, Math.floor(Math.random() * allTracks.length));
  });

  function renderHomeDynamic() {
    document.getElementById('heroEyebrow').textContent = greeting();
    renderHeroContinue();
    renderQuickPicks();
    renderRecent();
  }

  function renderHome() {
    document.getElementById('heroSub').textContent = allTracks.length
      ? `${allTracks.length} آهنگ در کتابخانه‌ی توست. یکی رو انتخاب کن یا بذار تصادفی پخش بشه.`
      : 'کتابخانه خالیه؛ فایل‌های صوتی رو اضافه کن تا اینجا ظاهر بشن.';
    document.getElementById('heroPlayAll').disabled = document.getElementById('heroShuffle').disabled = !allTracks.length;
    renderHomeDynamic();
    fillRail('newSection', 'newRail', allTracks.length > 5 ? allTracks.slice(0, 12) : []);
    const top = allTracks.filter((t) => (t.plays || 0) > 0).sort((a, b) => b.plays - a.plays).slice(0, 12);
    fillRail('topSection', 'topRail', top.length >= 3 ? top : []);
    renderAllGrid();
  }

  let ctxMenu = null;
  function closeTrackMenu() {
    if (!ctxMenu) return;
    ctxMenu.remove(); ctxMenu = null;
    document.removeEventListener('mousedown', onMenuOutside, true);
    document.removeEventListener('keydown', onMenuKey, true);
    window.removeEventListener('scroll', closeTrackMenu, true);
    window.removeEventListener('resize', closeTrackMenu);
  }
  function onMenuOutside(e) { if (ctxMenu && !ctxMenu.contains(e.target)) closeTrackMenu(); }
  function onMenuKey(e) {
    if (!ctxMenu) return;
    const items = [...ctxMenu.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); closeTrackMenu(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  }

  function openTrackMenu(track, x, y, anchor) {
    closeTrackMenu();
    const full = allTracks.find((t) => t.id === track.id) || track;
    const items = [
      { icon: 'fa-forward-step', label: 'پخش بعدی', run: () => { const r = Player.playNext(track); showToast(r === 'started' ? 'پخش شروع شد' : 'بعد از آهنگ فعلی پخش می‌شه'); } },
      { icon: 'fa-list-ol', label: 'افزودن به صف پخش', run: () => { const r = Player.addToQueue(track); showToast(r === 'started' ? 'پخش شروع شد' : 'به صف پخش اضافه شد'); } },
      { icon: 'fa-plus', label: 'افزودن به پلی‌لیست…', run: () => openAddToPlaylistMenu(anchor, track.id) },
      { icon: full.liked ? 'fa-heart-crack' : 'fa-heart', label: full.liked ? 'حذف از پسندیده‌ها' : 'پسندیدن', run: () => toggleLike(full, null).then(() => { if (!document.getElementById('view-home').classList.contains('d-none')) renderQuickPicks(); }) },
      { sep: true },
      { icon: 'fa-share-nodes', label: 'اشتراک‌گذاری…', run: () => Share.open(full) },
      { icon: 'fa-circle-info', label: 'صفحه‌ی آهنگ و ترانه', run: () => openTrackPage(track.id) },
      { icon: 'fa-link', label: 'کپی لینک', run: async () => {
        try { await navigator.clipboard.writeText(full.share_url); showToast('لینک کپی شد'); } catch (e) { showToast(full.share_url); }
      } },
    ];
    ctxMenu = document.createElement('div');
    ctxMenu.className = 'ctx-menu';
    ctxMenu.setAttribute('role', 'menu');
    ctxMenu.innerHTML = items.map((it, i) => it.sep ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}"><i class="fa-solid ${it.icon}" aria-hidden="true"></i><span>${it.label}</span></button>`).join('');
    document.body.appendChild(ctxMenu);
    ctxMenu.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const it = items[parseInt(b.dataset.i, 10)];
      closeTrackMenu();
      it.run();
    });
    const w = ctxMenu.offsetWidth, h = ctxMenu.offsetHeight;
    ctxMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
    ctxMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
    ctxMenu.querySelector('button').focus({ preventScroll: true });
    document.addEventListener('mousedown', onMenuOutside, true);
    document.addEventListener('keydown', onMenuKey, true);
    window.addEventListener('scroll', closeTrackMenu, true);
    window.addEventListener('resize', closeTrackMenu);
  }

  function syncAppearance() {
    const theme = localStorage.getItem('topolify_theme') || 'dark';
    const accent = localStorage.getItem('topolify_accent') || 'green';
    document.querySelectorAll('[data-theme-opt]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeOpt === theme)));
    document.querySelectorAll('[data-accent-opt]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.accentOpt === accent)));
  }
  document.querySelectorAll('[data-theme-opt]').forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem('topolify_theme', b.dataset.themeOpt);
    TopolifyPrefs.applyTheme(b.dataset.themeOpt);
    syncAppearance();
  }));
  document.querySelectorAll('[data-accent-opt]').forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem('topolify_accent', b.dataset.accentOpt);
    TopolifyPrefs.applyAccent(b.dataset.accentOpt);
    syncAppearance();
  }));
  syncAppearance();


  let collections = [];

  function collectionArt(c, cls = '') {
    if (c.covers.length >= 4) return `<div class="mosaic ${cls}">${c.covers.slice(0, 4).map((src) => `<img src="${escapeHtml(src)}" alt="" loading="lazy">`).join('')}</div>`;
    return `<img class="${cls}" src="${escapeHtml(c.covers[0] || 'assets/img/default-art.svg')}" alt="" loading="lazy">`;
  }
  const fmtTotal = (sec) => {
    if (!sec) return '';
    const m = Math.round(sec / 60);
    return m >= 60 ? `${Math.floor(m / 60)} ساعت و ${m % 60} دقیقه` : `${m} دقیقه`;
  };

  async function loadCollections() {
    try {
      const res = await fetch('api/collections.php');
      collections = res.ok ? (await res.json()).collections : [];
    } catch (e) { collections = []; }
    document.getElementById('collectionsNav').classList.toggle('d-none', !collections.length);
    document.getElementById('collectionList').innerHTML = collections.map((c) =>
      `<a href="#/collection/${c.id}" class="playlist-item collection-item" data-id="${c.id}">${escapeHtml(c.name)} <span class="pl-count">(${c.track_count})</span></a>`).join('');
    document.querySelectorAll('#collectionList .collection-item').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault(); openCollection(parseInt(a.dataset.id, 10)); closeSidebar();
    }));
    const sec = document.getElementById('collectionsSection'), rail = document.getElementById('collectionRail');
    sec.classList.toggle('d-none', !collections.length);
    rail.innerHTML = collections.map((c) => `
      <div class="track-card collection-card" data-id="${c.id}" tabindex="0">
        <div class="art-wrap">${collectionArt(c)}
          <button class="card-play" title="پخش همه" aria-label="پخش ${escapeHtml(c.name)}"><i class="fa-solid fa-play" aria-hidden="true"></i></button></div>
        <div class="card-title">${escapeHtml(c.name)}</div>
        <div class="card-artist">${c.track_count} آهنگ</div>
      </div>`).join('');
    rail.querySelectorAll('.collection-card').forEach((card) => {
      const id = parseInt(card.dataset.id, 10);
      card.addEventListener('click', () => openCollection(id));
      card.addEventListener('keydown', (e) => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCollection(id); } });
      card.querySelector('.card-play').addEventListener('click', async (e) => {
        e.stopPropagation();
        const data = await fetchCollection(id);
        if (data) Player.playQueue(data.list, 0);
      });
    });
  }

  async function fetchCollection(id) {
    try {
      const res = await fetch('api/collections.php?id=' + id);
      if (!res.ok) return null;
      const data = await res.json();
      await tracksReady;
      data.list = data.tracks.map((t) => allTracks.find((x) => x.id === t.id) || t);
      return data;
    } catch (e) { return null; }
  }

  async function openCollection(id, opts = {}) {
    const data = await fetchCollection(id);
    if (!data) { showToast('این گروه پیدا نشد'); showView('home', { noHash: opts.noHash }); return; }
    collectionId = id;
    renderCollectionPage(data);
    if (opts.replace) setHash('#/collection/' + id, true);
    showView('collection', { noHash: opts.noHash || opts.replace });
    window.scrollTo(0, 0);
    const main = document.getElementById('mainContent');
    if (main) main.scrollTop = 0;
  }

  function renderCollectionPage(data) {
    const c = data.collection, list = data.list;
    const view = document.getElementById('view-collection');
    const total = fmtTotal(c.duration);
    view.innerHTML = `
      <div class="np-hero">
        <div class="col-cover">${collectionArt(c)}</div>
        <div class="np-info">
          <span class="np-eyebrow">پلی‌لیست تپلیفای</span>
          <h1 class="np-title">${escapeHtml(c.name)}</h1>
          ${c.description ? `<div class="np-sub">${escapeHtml(c.description)}</div>` : ''}
          <div class="np-sub">${list.length} آهنگ${total ? ' · ' + total : ''}</div>
          <div class="np-actions">
            <button type="button" class="np-play" id="colPlay" aria-label="پخش همه"><i class="fa-solid fa-play" aria-hidden="true"></i></button>
            <button type="button" class="np-icon" id="colShuffle" title="پخش تصادفی" aria-label="پخش تصادفی"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button>
            <button type="button" class="np-icon" id="colShare" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
            <button type="button" class="np-chip" id="colSave"><i class="fa-solid fa-bookmark" aria-hidden="true"></i> ذخیره در پلی‌لیست‌های من</button>
          </div>
        </div>
      </div>
      <div class="np-body one-col"><section><h2>آهنگ‌ها</h2><div id="colTracks" class="track-list"></div></section></div>`;
    const $ = (sel) => view.querySelector(sel);

    const first = c.covers[0] || 'assets/img/default-art.svg';
    Share.loadImage(first).then((img) => {
      if (!img || collectionId !== c.id) return;
      const col = Share.dominantColor(img);
      const sat = Math.round(Math.max(0.35, Math.min(0.75, col.s)) * 100), lit = Math.round(Math.max(0.28, Math.min(0.42, col.l)) * 100);
      $('.np-hero').style.setProperty('--np-color', `hsl(${col.h.toFixed(0)} ${sat}% ${lit}%)`);
    });

    $('#colTracks').innerHTML = list.map((t, i) => trackRowHtml(t, i)).join('');
    wireList($('#colTracks'), list);

    $('#colPlay').addEventListener('click', () => {
      if (!list.length) return;
      if (Player.isShuffle()) Player.toggleShuffle();
      Player.playQueue(list, 0);
    });
    $('#colShuffle').addEventListener('click', () => {
      if (!list.length) return;
      if (!Player.isShuffle()) Player.toggleShuffle();
      Player.playQueue(list, Math.floor(Math.random() * list.length));
    });
    $('#colShare').addEventListener('click', async () => {
      const url = c.share_url;
      if (navigator.share) { try { await navigator.share({ title: c.name, text: c.name + ' — تپلیفای', url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); showToast('لینک گروه کپی شد'); } catch (e) { showToast(url); }
    });
    $('#colSave').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!list.length || btn.disabled) return;
      btn.disabled = true;
      try {
        const post = (url, body) => apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
        const created = await post('api/playlists.php', { action: 'create', name: c.name });
        if (!created.id) throw new Error(created.error || 'ساخت پلی‌لیست ممکن نشد');
        for (const t of list) await post('api/playlists.php?action=add', { playlist_id: created.id, track_id: t.id });
        await loadPlaylists();
        showToast('«' + c.name + '» در پلی‌لیست‌های تو ذخیره شد');
        btn.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> ذخیره شد';
      } catch (err) { showToast(err.message || 'ذخیره ممکن نشد'); btn.disabled = false; }
    });
  }

  LocalLibrary.init((queue, idx) => Player.playQueue(queue, idx));

  function openFullPlayer() {
    if (!Player.currentTrack()) { showToast('اول یک آهنگ پخش کن'); return; }
    if (FullPlayer.isOpen()) return;
    setHash('#/player');
    FullPlayer.open();
  }
  function requestCloseFull() {
    if (location.hash === '#/player') history.back(); else FullPlayer.close();
  }
  function closeFullThen(fn) {
    FullPlayer.close();
    if (location.hash === '#/player') history.replaceState(null, '', location.pathname + location.search + '#/home');
    fn();
  }
  FullPlayer.init({
    getFull: (t) => allTracks.find((x) => x.id === t.id) || t,
    toggleLike: (t, btn) => toggleLike(allTracks.find((x) => x.id === t.id) || t, btn),
    cycleSpeed,
    speedLabel,
    openSong: (t) => closeFullThen(() => openTrackPage(t.id)),
    openQueue: () => closeFullThen(() => document.getElementById('queueToggleBtn').click()),
    requestClose: requestCloseFull,
  });
  document.getElementById('expandPlayerBtn').addEventListener('click', openFullPlayer);

  const resumeToggle = document.getElementById('resumeToggle');
  resumeToggle.checked = localStorage.getItem('topolify_resume') !== '0';
  resumeToggle.addEventListener('change', () => localStorage.setItem('topolify_resume', resumeToggle.checked ? '1' : '0'));

  const motionToggle = document.getElementById('reduceMotionToggle');
  motionToggle.checked = document.documentElement.classList.contains('reduce-motion');
  motionToggle.addEventListener('change', () => {
    document.documentElement.classList.toggle('reduce-motion', motionToggle.checked);
    localStorage.setItem('topolify_reduce_motion', motionToggle.checked ? '1' : '0');
  });

  document.getElementById('resetSettingsBtn').addEventListener('click', () => {
    if (!confirm('همه‌ی تنظیمات ذخیره‌شده (صدا، اکولایزر، آخرین آهنگ، …) بازنشانی بشه؟')) return;
    Object.keys(localStorage).filter((k) => k.startsWith('topolify_')).forEach((k) => localStorage.removeItem(k));
    location.reload();
  });

  let installEvent = null;
  const installBtn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; installBtn.hidden = false; });
  window.addEventListener('appinstalled', () => { installBtn.hidden = true; installEvent = null; showToast('برنامه نصب شد 🎉'); });
  installBtn.addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    installEvent = null; installBtn.hidden = true;
  });

  const sharedMeta = document.querySelector('meta[name="open-track"]');

  function restoreLast() {
    if (localStorage.getItem('topolify_resume') === '0') return;
    if (sharedMeta || document.querySelector('meta[name="open-collection"]') || Player.currentTrack()) return;
    const last = Player.readLast();
    if (!last || !Array.isArray(last.ids) || !last.ids.length) return;
    const list = last.ids.map((id) => allTracks.find((t) => t.id === id)).filter(Boolean);
    const idx = list.findIndex((t) => t.id === last.id);
    if (idx < 0) return;
    Player.restore(list, idx, Number(last.pos) || 0);
  }

  tracksReady = loadTracks().then(refreshNowPlayingHighlight).then(restoreLast).then(renderHomeDynamic);
  loadPlaylists();
  loadCollections();
  const colMeta = document.querySelector('meta[name="open-collection"]');
  if (sharedMeta) history.replaceState(null, '', location.pathname + '#/track/' + sharedMeta.content);
  else if (colMeta) history.replaceState(null, '', location.pathname + '#/collection/' + colMeta.content);
  route();

  let offlineBanner = null;
  function syncOnline() {
    if (!navigator.onLine && !offlineBanner) {
      offlineBanner = document.createElement('div');
      offlineBanner.className = 'offline-banner';
      offlineBanner.setAttribute('role', 'status');
      offlineBanner.textContent = 'آفلاین هستی — فقط آهنگ‌های کش‌شده پخش می‌شوند.';
      document.body.appendChild(offlineBanner);
    } else if (navigator.onLine && offlineBanner) {
      offlineBanner.remove(); offlineBanner = null;
      loadPlaylists();
    }
  }
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();
})();
