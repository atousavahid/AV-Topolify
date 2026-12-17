(() => {
  const CSRF = document.querySelector('meta[name="csrf-token"]').content;
  const $ = (id) => document.getElementById(id);
  const TRACKS = JSON.parse($('tracksJson').textContent);
  const byId = new Map(TRACKS.map((t) => [t.id, t]));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }
  async function api(action, body, method = 'POST') {
    const res = await fetch('actions.php?action=' + action, {
      method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': CSRF },
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    });
    let data = {}; try { data = await res.json(); } catch (e) { }
    if (!res.ok) throw new Error(data.error || 'خطا در ارتباط با سرور');
    return data;
  }
  const open = (id) => $(id).classList.remove('d-none');
  const close = (id) => $(id).classList.add('d-none');

  $('collectionList').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const row = btn.closest('.collection-admin-row');
    const id = parseInt(row.dataset.id, 10);
    try {
      if (btn.dataset.act === 'edit') return openEditor(id);
      if (btn.dataset.act === 'delete') {
        if (!confirm('این گروه حذف بشه؟ (آهنگ‌ها حذف نمی‌شن)')) return;
        await api('collection_delete', { id });
      } else if (btn.dataset.act === 'toggle') await api('collection_toggle', { id });
      else await api('collection_move', { id, dir: btn.dataset.act });
      location.reload();
    } catch (err) { toast(err.message); }
  });
  $('newCollectionBtn').addEventListener('click', () => openEditor(0));

  let selected = [];

  async function openEditor(id) {
    $('colError').classList.add('d-none');
    $('colId').value = id || '';
    $('collectionModalTitle').textContent = id ? 'ویرایش گروه' : 'گروه جدید';
    $('colName').value = ''; $('colDesc').value = ''; $('colPublished').checked = true; $('colSearch').value = '';
    selected = [];
    if (id) {
      try {
        const d = await api('collection_get&id=' + id, null, 'GET');
        $('colName').value = d.collection.name; $('colDesc').value = d.collection.description;
        $('colPublished').checked = !!d.collection.is_published;
        selected = d.track_ids.filter((t) => byId.has(t));
      } catch (err) { toast(err.message); return; }
    }
    renderPicker();
    open('collectionModalBackdrop');
    $('colName').focus();
  }

  function renderPicker() {
    const q = $('colSearch').value.trim().toLowerCase();
    const chosen = new Set(selected);
    $('colAll').innerHTML = TRACKS
      .filter((t) => !q || (t.title + ' ' + t.artist).toLowerCase().includes(q))
      .map((t) => `<button type="button" class="col-item ${chosen.has(t.id) ? 'on' : ''}" data-add="${t.id}">
          <i class="fa-solid ${chosen.has(t.id) ? 'fa-circle-check' : 'fa-circle-plus'}"></i>
          <span><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span></button>`).join('')
      || '<p class="empty-hint">آهنگی پیدا نشد.</p>';
    $('colSelCount').textContent = selected.length;
    $('colSel').innerHTML = selected.map((id, i) => {
      const t = byId.get(id);
      return `<div class="col-item sel" data-i="${i}">
          <span class="col-n">${i + 1}</span>
          <span><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span>
          <span class="col-ctl">
            <button type="button" data-mv="-1" aria-label="بالا"${i === 0 ? ' disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
            <button type="button" data-mv="1" aria-label="پایین"${i === selected.length - 1 ? ' disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
            <button type="button" data-rm="1" aria-label="حذف"><i class="fa-solid fa-xmark"></i></button>
          </span></div>`;
    }).join('') || '<p class="empty-hint">از لیست سمت راست آهنگ اضافه کن.</p>';
  }

  $('colSearch').addEventListener('input', renderPicker);
  $('colAll').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const id = parseInt(b.dataset.add, 10);
    selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    renderPicker();
  });
  $('colSel').addEventListener('click', (e) => {
    const row = e.target.closest('.col-item.sel');
    const btn = e.target.closest('button');
    if (!row || !btn) return;
    const i = parseInt(row.dataset.i, 10);
    if (btn.dataset.rm) selected.splice(i, 1);
    else { const j = i + parseInt(btn.dataset.mv, 10); if (j >= 0 && j < selected.length) [selected[i], selected[j]] = [selected[j], selected[i]]; }
    renderPicker();
  });
  $('colClear').addEventListener('click', () => { selected = []; renderPicker(); });
  $('colCancelBtn').addEventListener('click', () => close('collectionModalBackdrop'));
  $('collectionModalBackdrop').addEventListener('mousedown', (e) => { if (e.target.id === 'collectionModalBackdrop') close('collectionModalBackdrop'); });

  $('colSaveBtn').addEventListener('click', async () => {
    const name = $('colName').value.trim();
    const err = $('colError');
    if (!name) { err.textContent = 'نام گروه را وارد کن.'; err.classList.remove('d-none'); return; }
    $('colSaveBtn').disabled = true;
    try {
      await api('collection_save', {
        id: parseInt($('colId').value, 10) || 0, name, description: $('colDesc').value,
        is_published: $('colPublished').checked, track_ids: selected,
      });
      location.reload();
    } catch (e2) { err.textContent = e2.message; err.classList.remove('d-none'); $('colSaveBtn').disabled = false; }
  });

  const bulkBtn = $('bulkCollectionBtn');
  const checkedIds = () => [...document.querySelectorAll('#adminTrackList .row-check:checked')]
    .map((c) => parseInt(c.closest('.admin-table-row').dataset.id, 10));
  function syncBulk() {
    const n = checkedIds().length;
    $('bulkColCount').textContent = n;
    bulkBtn.classList.toggle('d-none', n === 0);
  }
  document.addEventListener('change', (e) => { if (e.target.matches('.row-check, #selectAllCheck')) setTimeout(syncBulk, 0); });
  syncBulk();

  const sel = $('bulkColSelect');
  bulkBtn.addEventListener('click', () => {
    const rows = [...document.querySelectorAll('#collectionList .collection-admin-row')];
    sel.innerHTML = rows.map((r) => `<option value="${r.dataset.id}">${esc(r.querySelector('strong').textContent)}</option>`).join('')
      + '<option value="new">➕ گروه جدید…</option>';
    $('bulkColNewWrap').classList.toggle('d-none', sel.value !== 'new');
    $('bulkColError').classList.add('d-none');
    open('bulkColBackdrop');
  });
  sel.addEventListener('change', () => $('bulkColNewWrap').classList.toggle('d-none', sel.value !== 'new'));
  $('bulkColCancel').addEventListener('click', () => close('bulkColBackdrop'));
  $('bulkColSave').addEventListener('click', async () => {
    const ids = checkedIds();
    try {
      if (sel.value === 'new') {
        const name = $('bulkColNewName').value.trim();
        if (!name) throw new Error('نام گروه را وارد کن.');
        await api('collection_save', { name, description: '', is_published: true, track_ids: ids });
      } else {
        await api('collection_add_tracks', { id: parseInt(sel.value, 10), track_ids: ids });
      }
      location.reload();
    } catch (err) { const e = $('bulkColError'); e.textContent = err.message; e.classList.remove('d-none'); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    close('collectionModalBackdrop'); close('bulkColBackdrop');
  });
})();
