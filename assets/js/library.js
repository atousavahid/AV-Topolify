const LocalLibrary = (() => {
  const listEl = document.getElementById('localTrackList');
  const input = document.getElementById('localFileInput');
  let cached = [];
  let onPlay = () => {};

  function parseName(filename) {
    const base = filename.replace(/\.[^.]+$/, '');
    if (base.includes(' - ')) {
      const [artist, title] = base.split(' - ', 2).map((s) => s.trim());
      if (artist && title) return { artist, title };
    }
    return { artist: 'دستگاه من', title: base };
  }

  async function refresh() {
    cached = await LocalDB.getAll();
    render();
  }

  function render() {
    if (!cached.length) {
      listEl.innerHTML = '<div class="empty-hint">هنوز فایلی انتخاب نشده — از بالا چند فایل انتخاب کن تا گوش بدی.</div>';
      return;
    }
    listEl.innerHTML = cached.map((t, i) => `
      <div class="track-row" data-idx="${i}">
        <span class="row-index"><span class="row-index-num">${i + 1}</span><i class="fa-solid fa-play row-play-icon"></i></span>
        <div class="row-main">
          <img src="assets/img/default-art.svg" alt="">
          <div class="row-text">
            <div class="row-title">${escapeHtml(t.title)}</div>
            <div class="row-artist">${escapeHtml(t.artist)}</div>
          </div>
        </div>
        <span class="row-time"></span>
        <div class="row-actions">
          <button class="remove-local-btn" title="حذف" data-id="${t.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.remove-local-btn')) return;
        const idx = parseInt(row.dataset.idx, 10);
        playFromIndex(idx);
      });
    });
    listEl.querySelectorAll('.remove-local-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await LocalDB.remove(parseInt(btn.dataset.id, 10));
        refresh();
      });
    });
  }

  function toQueue() {
    return cached.map((t) => ({
      id: 'local-' + t.id,
      title: t.title,
      artist: t.artist,
      src: URL.createObjectURL(t.blob),
      art: null,
      isLocal: true,
    }));
  }

  function playFromIndex(idx) {
    onPlay(toQueue(), idx);
  }

  input.addEventListener('change', async () => {
    const files = Array.from(input.files || []);
    for (const file of files) {
      const { artist, title } = parseName(file.name);
      await LocalDB.addTrack({ name: file.name, blob: file, artist, title, addedAt: Date.now() });
    }
    input.value = '';
    refresh();
  });

  const dropZone = document.querySelector('.upload-drop');
  ['dragover', 'dragleave', 'drop'].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => e.preventDefault());
  });
  dropZone.addEventListener('drop', async (e) => {
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('audio/'));
    for (const file of files) {
      const { artist, title } = parseName(file.name);
      await LocalDB.addTrack({ name: file.name, blob: file, artist, title, addedAt: Date.now() });
    }
    refresh();
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  return {
    init(playCallback) { onPlay = playCallback; refresh(); },
  };
})();
