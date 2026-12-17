(() => {
  const toast = document.getElementById('toast');
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  const CSRF = document.querySelector('meta[name="csrf-token"]')?.content || '';
  function apiFetch(url, options = {}) {
    options.headers = Object.assign({}, options.headers, { 'X-CSRF-Token': CSRF });
    return fetch(url, options);
  }

  const fileInput = document.getElementById('adminFileInput');
  const dropZone = document.querySelector('.upload-drop');
  const progressEl = document.getElementById('uploadProgress');

  function uploadOne(file, onProgress) {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'actions.php?action=upload');
      xhr.setRequestHeader('X-CSRF-Token', CSRF);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          resolve(data.results && data.results[0] ? data.results[0] : { ok: false, reason: data.error || 'ناموفق' });
        } catch (e) { resolve({ ok: false, reason: xhr.status === 413 ? 'حجم فایل از حد مجاز سرور بیشتر است' : 'پاسخ نامعتبر از سرور' }); }
      };
      xhr.onerror = () => resolve({ ok: false, reason: 'خطای شبکه' });
      const form = new FormData();
      form.append('files[]', file);
      xhr.send(form);
    });
  }

  let uploading = false;
  async function uploadFiles(files) {
    if (!files.length || uploading) return;
    uploading = true;
    progressEl.innerHTML = files.map((f, i) => `
      <div class="upload-progress-item" id="up-${i}"><span>${escapeHtml(f.name)}</span><span class="up-state" dir="ltr">0%</span></div>`).join('');
    let okCount = 0;
    for (let i = 0; i < files.length; i++) {
      const row = document.getElementById('up-' + i);
      const state = row.querySelector('.up-state');
      const r = await uploadOne(files[i], (pct) => { state.textContent = pct + '%'; });
      row.classList.add(r.ok ? 'ok' : 'fail');
      state.innerHTML = r.ok ? '<i class="fa-solid fa-circle-check"></i>' : `<i class="fa-solid fa-circle-exclamation"></i> ${escapeHtml(r.reason || 'ناموفق')}`;
      if (r.ok) okCount++;
    }
    uploading = false;
    if (okCount) {
      showToast('آپلود کامل شد — در حال بارگذاری مجدد کتابخانه…');
      setTimeout(() => location.reload(), 1400);
    }
  }

  fileInput.addEventListener('change', () => uploadFiles(Array.from(fileInput.files || [])));
  ['dragover', 'dragleave'].forEach((evt) => dropZone.addEventListener(evt, (e) => e.preventDefault()));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadFiles(Array.from(e.dataTransfer.files || []));
  });

  const searchInput = document.getElementById('adminSearchInput');
  const trackList = document.getElementById('adminTrackList');
  const noResultsHint = document.getElementById('noResultsHint');
  const allRows = () => Array.from(trackList.querySelectorAll('.admin-table-row'));

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    let visible = 0;
    allRows().forEach((row) => {
      const match = !q || row.dataset.title.includes(q) || row.dataset.artist.includes(q);
      row.classList.toggle('d-none', !match);
      if (match) visible++;
    });
    noResultsHint.classList.toggle('d-none', visible !== 0 || allRows().length === 0);
    document.getElementById('trackCount').textContent = visible;
  }
  searchInput.addEventListener('input', applyFilter);

  let sortKey = null, sortDir = 1;
  document.querySelectorAll('.sortable').forEach((head) => {
    head.addEventListener('click', () => {
      const key = head.dataset.sort;
      sortDir = (sortKey === key) ? -sortDir : 1;
      sortKey = key;
      document.querySelectorAll('.sortable i').forEach((i) => i.className = 'fa-solid fa-sort');
      head.querySelector('i').className = 'fa-solid ' + (sortDir === 1 ? 'fa-sort-up' : 'fa-sort-down');

      const rows = allRows();
      const numeric = ['duration', 'filesize', 'plays'].includes(key);
      rows.sort((a, b) => {
        let va = a.dataset[key], vb = b.dataset[key];
        if (numeric) { va = parseInt(va, 10); vb = parseInt(vb, 10); return (va - vb) * sortDir; }
        return va.localeCompare(vb, 'fa') * sortDir;
      });
      rows.forEach((r) => trackList.appendChild(r));
    });
  });

  const selectAllCheck = document.getElementById('selectAllCheck');
  const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
  const bulkCount = document.getElementById('bulkCount');

  function updateBulkUi() {
    const checked = trackList.querySelectorAll('.row-check:checked').length;
    bulkCount.textContent = checked;
    bulkDeleteBtn.classList.toggle('d-none', checked === 0);
  }
  selectAllCheck.addEventListener('change', () => {
    allRows().filter((r) => !r.classList.contains('d-none')).forEach((r) => {
      r.querySelector('.row-check').checked = selectAllCheck.checked;
    });
    updateBulkUi();
  });
  trackList.addEventListener('change', (e) => {
    if (e.target.classList.contains('row-check')) updateBulkUi();
  });

  bulkDeleteBtn.addEventListener('click', async () => {
    const ids = allRows()
      .filter((r) => r.querySelector('.row-check').checked)
      .map((r) => parseInt(r.dataset.id, 10));
    if (!ids.length) return;
    if (!confirm(`${ids.length} آهنگ برای همیشه از پوشه موسیقی حذف شود؟`)) return;
    try {
      const res = await apiFetch('actions.php?action=delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (res.ok) {
        ids.forEach((id) => document.querySelector(`.admin-table-row[data-id="${id}"]`)?.remove());
        showToast('آهنگ‌های انتخاب‌شده حذف شدند');
        selectAllCheck.checked = false;
        updateBulkUi();
        applyFilter();
      } else {
        showToast('حذف ناموفق بود');
      }
    } catch (e) {
      showToast('ارتباط با سرور برقرار نشد');
    }
  });

  trackList.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('.delete-track-btn');
    if (delBtn) {
      if (!confirm('این آهنگ برای همیشه از پوشه موسیقی حذف شود؟')) return;
      const id = parseInt(delBtn.dataset.id, 10);
      try {
        const res = await apiFetch('actions.php?action=delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        if (res.ok) {
          document.querySelector(`.admin-table-row[data-id="${id}"]`)?.remove();
          showToast('آهنگ حذف شد');
          applyFilter();
        } else {
          showToast('حذف ناموفق بود');
        }
      } catch (e) {
        showToast('ارتباط با سرور برقرار نشد');
      }
      return;
    }
    const editBtn = e.target.closest('.edit-track-btn');
    if (editBtn) openEditModal(parseInt(editBtn.dataset.id, 10));
  });

  const editBackdrop = document.getElementById('editModalBackdrop');
  const editError = document.getElementById('editError');

  function openEditModal(id) {
    const row = document.querySelector(`.admin-table-row[data-id="${id}"]`);
    if (!row) return;
    document.getElementById('editTrackId').value = id;
    document.getElementById('editTitle').value = row.querySelector('.col-title').title;
    document.getElementById('editArtist').value = row.children[2].title;
    document.getElementById('editAlbum').value = row.dataset.album || '';
    const lyr = document.getElementById('editLyrics');
    lyr.value = ''; lyr.disabled = true; lyr.dataset.loaded = '';
    fetch('../api/lyrics.php?id=' + id).then((r) => r.json()).then((d) => {
      if (parseInt(document.getElementById('editTrackId').value, 10) !== id) return;
      lyr.value = d.lyrics || ''; lyr.disabled = false; lyr.dataset.loaded = '1';
    }).catch(() => { lyr.disabled = false; });
    document.getElementById('editArtFile').value = '';
    editError.classList.add('d-none');
    editBackdrop.classList.remove('d-none');
    document.getElementById('editTitle').focus();
  }
  document.getElementById('editCancelBtn').addEventListener('click', () => editBackdrop.classList.add('d-none'));

  document.getElementById('editSaveBtn').addEventListener('click', async () => {
    const id = parseInt(document.getElementById('editTrackId').value, 10);
    const title = document.getElementById('editTitle').value.trim();
    const artist = document.getElementById('editArtist').value.trim();
    const album = document.getElementById('editAlbum').value.trim();
    const artFile = document.getElementById('editArtFile').files[0];
    editError.classList.add('d-none');
    if (!title) {
      editError.textContent = 'عنوان نمی‌تواند خالی باشد';
      editError.classList.remove('d-none');
      return;
    }

    try {
      const res = await apiFetch('actions.php?action=update_track', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ id, title, artist, album },
          document.getElementById('editLyrics').dataset.loaded ? { lyrics: document.getElementById('editLyrics').value } : {})),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        editError.textContent = data.error || 'خطایی رخ داد';
        editError.classList.remove('d-none');
        return;
      }

      if (artFile) {
        const form = new FormData();
        form.append('id', id);
        form.append('art', artFile);
        const artRes = await apiFetch('actions.php?action=update_art', { method: 'POST', body: form });
        const artData = await artRes.json().catch(() => ({}));
        if (!artRes.ok) {
          editError.textContent = artData.error || 'ذخیره تصویر ناموفق بود';
          editError.classList.remove('d-none');
          return;
        }
      }

      const row = document.querySelector(`.admin-table-row[data-id="${id}"]`);
      if (row) {
        row.querySelector('.col-title').textContent = title;
        row.querySelector('.col-title').title = title;
        row.dataset.title = title.toLowerCase();
        row.children[2].textContent = artist || 'Unknown Artist';
        row.children[2].title = artist || 'Unknown Artist';
        row.dataset.artist = (artist || 'unknown artist').toLowerCase();
      }
      editBackdrop.classList.add('d-none');
      showToast('تغییرات ذخیره شد');
    } catch (e) {
      editError.textContent = 'ارتباط با سرور برقرار نشد. اتصال یا صفحه را بررسی کن.';
      editError.classList.remove('d-none');
    }
  });

  const pwBackdrop = document.getElementById('pwModalBackdrop');
  document.getElementById('passwordBtn').addEventListener('click', () => pwBackdrop.classList.remove('d-none'));
  document.getElementById('pwCancelBtn').addEventListener('click', () => pwBackdrop.classList.add('d-none'));
  document.getElementById('pwSaveBtn').addEventListener('click', async () => {
    const current = document.getElementById('currentPw').value;
    const newPw = document.getElementById('newPw').value;
    const errEl = document.getElementById('pwError');
    errEl.classList.add('d-none');
    if (!current || !newPw) {
      errEl.textContent = 'رمز فعلی و رمز جدید را وارد کن';
      errEl.classList.remove('d-none');
      return;
    }
    try {
      const res = await apiFetch('actions.php?action=change_password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current, new: newPw }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        location.href = 'logout.php';
      } else {
        errEl.textContent = data.error || 'خطایی رخ داد. دوباره تلاش کن.';
        errEl.classList.remove('d-none');
      }
    } catch (e) {
      errEl.textContent = 'ارتباط با سرور برقرار نشد. اتصال یا صفحه را بررسی کن.';
      errEl.classList.remove('d-none');
    }
  });
})();
