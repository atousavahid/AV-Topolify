const Share = (() => {
  const FORMATS = {
    story:  { w: 1080, h: 1920, cover: 820, coverY: 330, titleY: 1290, barsY: 1690, brandY: 150, footY: 1830 },
    square: { w: 1080, h: 1080, cover: 450, coverY: 118, titleY: 685,  barsY: 990,  brandY: 66,  footY: 1052 },
  };
  const FONT = "Vazirmatn, 'Segoe UI', Tahoma, sans-serif";
  const ACCENT = '#1db954';

  let root, canvas, ctx, linkInput, nativeBtn, opener = null;
  let current = null;
  let format = localStorage.getItem('topolify_share_format') === 'square' ? 'square' : 'story';
  let renderToken = 0;

  const $ = (sel, el = root) => el.querySelector(sel);
  const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'share-backdrop';
    root.hidden = true;
    root.innerHTML = `
      <div class="share-sheet" role="dialog" aria-modal="true" aria-labelledby="shareTitle">
        <div class="share-head">
          <h3 id="shareTitle"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> اشتراک‌گذاری آهنگ</h3>
          <button type="button" class="share-close" aria-label="بستن"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>
        <div class="share-body">
          <div class="share-preview" data-format="${format}">
            <canvas aria-label="پیش‌نمایش بنر اشتراک‌گذاری"></canvas>
            <div class="share-loading" aria-hidden="true"><i class="fa-solid fa-spinner fa-spin"></i></div>
          </div>
          <div class="share-side">
            <div class="share-formats" role="group" aria-label="اندازه‌ی بنر">
              <button type="button" data-fmt="story">استوری ۹:۱۶</button>
              <button type="button" data-fmt="square">پست ۱:۱</button>
            </div>
            <label class="share-link">
              <span class="sr-only">لینک آهنگ</span>
              <input type="text" readonly dir="ltr" spellcheck="false">
              <button type="button" class="share-copy"><i class="fa-regular fa-copy" aria-hidden="true"></i> کپی</button>
            </label>
            <div class="share-actions">
              <button type="button" data-act="native"><i class="fa-solid fa-share-from-square" aria-hidden="true"></i><span>اشتراک‌گذاری…</span></button>
              <button type="button" data-act="download"><i class="fa-solid fa-download" aria-hidden="true"></i><span>ذخیره‌ی تصویر</span></button>
              <button type="button" data-act="telegram"><i class="fa-brands fa-telegram" aria-hidden="true"></i><span>تلگرام</span></button>
              <button type="button" data-act="whatsapp"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i><span>واتساپ</span></button>
              <button type="button" data-act="x"><i class="fa-brands fa-x-twitter" aria-hidden="true"></i><span>ایکس</span></button>
              <button type="button" data-act="email"><i class="fa-regular fa-envelope" aria-hidden="true"></i><span>ایمیل</span></button>
            </div>
            <p class="share-hint">برای استوری اینستاگرام، تصویر را ذخیره کن و در استوری بگذار.</p>
          </div>
        </div>
      </div>`;
    document.body.appendChild(root);

    canvas = $('canvas');
    ctx = canvas.getContext('2d');
    linkInput = $('.share-link input');
    nativeBtn = $('[data-act="native"]');
    if (!navigator.share) nativeBtn.hidden = true;

    $('.share-close').addEventListener('click', close);
    root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
    root.addEventListener('keydown', onKey);
    linkInput.addEventListener('focus', () => linkInput.select());
    $('.share-copy').addEventListener('click', copyLink);
    root.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => setFormat(b.dataset.fmt)));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not([hidden]), input')].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function setFormat(fmt) {
    if (!FORMATS[fmt]) return;
    format = fmt;
    localStorage.setItem('topolify_share_format', fmt);
    syncFormatButtons();
    render();
  }

  function syncFormatButtons() {
    root.querySelectorAll('[data-fmt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmt === format)));
    $('.share-preview').dataset.format = format;
  }

  function open(track) {
    if (!track || !track.id || track.isLocal) { toast('فقط آهنگ‌های کتابخانه‌ی سرور قابل اشتراک‌گذاری هستند.'); return; }
    build();
    current = track;
    opener = document.activeElement;
    linkInput.value = track.share_url || new URL('index.php?t=' + track.id, location.href).href;
    syncFormatButtons();
    root.hidden = false;
    document.body.classList.add('share-open');
    $('.share-close').focus();
    render();
  }

  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    renderToken++;
    document.body.classList.remove('share-open');
    if (opener && opener.focus) opener.focus();
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function dominantColor(img) {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true });
    try {
      x.drawImage(img, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0, wSum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        const w = 0.15 + (mx - mn) / 255;
        r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; wSum += w;
      }
      return rgbToHsl(r / wSum, g / wSum, b / wSum);
    } catch (e) {
      return { h: 145, s: 0.55, l: 0.4 };
    }
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }


  function drawMark(c, cx, cy, size) {
    const k = size / 512, x0 = cx - size / 2, y0 = cy - size / 2;
    c.save();
    c.translate(x0, y0); c.scale(k, k);
    const g = c.createLinearGradient(60, 30, 460, 490);
    g.addColorStop(0, '#4af59a'); g.addColorStop(0.52, '#12c9a4'); g.addColorStop(1, '#0d86d6');
    roundRect(c, 0, 0, 512, 512, 124); c.fillStyle = g; c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 34; c.beginPath(); c.arc(256, 256, 150, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fff';
    [[64, 0], [112, 1], [156, 2], [88, 3], [52, 4]].forEach(([h, i]) => {
      const w = 26, gap = 14, total = 5 * w + 4 * gap;
      roundRect(c, 256 - total / 2 + i * (w + gap), 256 - h / 2, w, h, 13); c.fill();
    });
    c.beginPath(); c.arc(362, 150, 27, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#12c9a4'; c.beginPath(); c.arc(362, 150, 11, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function wrapText(c, text, maxW, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (last.length > 1 && c.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.trimEnd() + '…';
    }
    return lines;
  }

  function barHeights(id, n) {
    let s = (Number(id) * 2654435761) >>> 0 || 1;
    const out = [];
    for (let i = 0; i < n; i++) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      out.push(0.25 + (s % 1000) / 1000 * 0.75);
    }
    return out;
  }

  async function drawCard(track, fmt, target, isStale = () => false) {
    const F = FORMATS[fmt];

    await Promise.all([
      document.fonts.load(`800 64px ${FONT}`), document.fonts.load(`500 40px ${FONT}`),
    ]).catch(() => {});
    const img = (await loadImage(track.art)) || (await loadImage('assets/img/default-art.svg'));
    if (isStale()) return;

    target.width = F.w; target.height = F.h;
    const c = target.getContext('2d');
    const hsl = img ? dominantColor(img) : { h: 145, s: 0.55, l: 0.4 };
    const top = `hsl(${hsl.h.toFixed(0)} ${Math.round(Math.max(0.4, Math.min(0.8, hsl.s)) * 100)}% ${Math.round(Math.max(0.3, Math.min(0.45, hsl.l)) * 100)}%)`;

    const g = c.createLinearGradient(0, 0, 0, F.h);
    g.addColorStop(0, top); g.addColorStop(0.62, '#161616'); g.addColorStop(1, '#0e0e0e');
    c.fillStyle = g; c.fillRect(0, 0, F.w, F.h);

    drawMark(c, F.w / 2 + 126, F.brandY, 64);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.font = `800 46px ${FONT}`;
    c.textAlign = 'right';
    c.fillText('تپلیفای', F.w / 2 + 126 - 82, F.brandY + 2);
    c.textAlign = 'center';

    const cx = (F.w - F.cover) / 2;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 70; c.shadowOffsetY = 30;
    roundRect(c, cx, F.coverY, F.cover, F.cover, 26);
    c.fillStyle = '#222'; c.fill();
    c.restore();
    if (img) {
      c.save();
      roundRect(c, cx, F.coverY, F.cover, F.cover, 26); c.clip();
      const s = Math.max(F.cover / img.width, F.cover / img.height);
      const dw = img.width * s, dh = img.height * s;
      c.drawImage(img, cx + (F.cover - dw) / 2, F.coverY + (F.cover - dh) / 2, dw, dh);
      c.restore();
    }

    const maxW = F.w - 200;
    let size = fmt === 'story' ? 78 : 56, lines;
    c.fillStyle = '#fff';
    for (; size >= 44; size -= 4) {
      c.font = `800 ${size}px ${FONT}`;
      lines = wrapText(c, track.title, maxW, fmt === 'story' ? 3 : 2);
      if (lines.length <= (fmt === 'story' ? 2 : 2) || size <= 48) break;
    }
    c.font = `800 ${size}px ${FONT}`;
    lines = wrapText(c, track.title, maxW, fmt === 'story' ? 3 : 2);
    let y = F.titleY;
    for (const ln of lines) { c.fillText(ln, F.w / 2, y); y += size * 1.3; }

    const asize = fmt === 'story' ? 46 : 38;
    c.font = `500 ${asize}px ${FONT}`;
    c.fillStyle = 'rgba(255,255,255,.78)';
    y += 8;
    for (const ln of wrapText(c, track.artist, maxW, 1)) { c.fillText(ln, F.w / 2, y + asize * 0.4); y += asize * 1.3; }

    const n = 38, bwid = 12, gap = 11, total = n * bwid + (n - 1) * gap;
    const bx = (F.w - total) / 2, hs = barHeights(track.id, n);
    const maxH = fmt === 'story' ? 110 : 70;
    c.fillStyle = 'rgba(255,255,255,.92)';
    hs.forEach((h, i) => {
      const bh = Math.round(maxH * h);
      roundRect(c, bx + i * (bwid + gap), F.barsY - bh / 2, bwid, bh, 6); c.fill();
    });

    c.font = `500 28px ${FONT}`; c.fillStyle = 'rgba(255,255,255,.55)';
    c.fillText('topolify.ir', F.w / 2, F.footY);
  }

  async function render() {
    const my = ++renderToken;
    const wrap = $('.share-preview');
    wrap.classList.add('loading');
    try {
      await drawCard(current, format, canvas, () => my !== renderToken);
    } catch (e) {
      console.error('share card failed', e);
    }
    if (my === renderToken) wrap.classList.remove('loading');
  }

  function cardBlob() {
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  const shareText = () => `${current.title} — ${current.artist}`;
  const url = () => linkInput.value;

  function track(via) {
    fetch('api/share.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() },
      body: JSON.stringify({ id: current.id, via }),
    }).catch(() => {});
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url());
    } catch (e) {
      linkInput.select();
      document.execCommand && document.execCommand('copy');
    }
    toast('لینک کپی شد');
    track('copy');
  }

  function openExternal(href) { window.open(href, '_blank', 'noopener,noreferrer'); }

  async function act(name) {
    const u = encodeURIComponent(url()), t = encodeURIComponent(shareText());
    switch (name) {
      case 'telegram': openExternal(`https://t.me/share/url?url=${u}&text=${t}`); break;
      case 'whatsapp': openExternal(`https://wa.me/?text=${encodeURIComponent(shareText() + '\n' + url())}`); break;
      case 'x': openExternal(`https://twitter.com/intent/tweet?text=${t}&url=${u}`); break;
      case 'email': location.href = `mailto:?subject=${t}&body=${encodeURIComponent(shareText() + '\n' + url())}`; break;
      case 'download': {
        const blob = await cardBlob();
        if (!blob) { toast('ساخت تصویر ممکن نشد'); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `topolify-${current.id}-${format}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        break;
      }
      case 'native': {
        try {
          const blob = await cardBlob();
          const file = blob && new File([blob], `topolify-${current.id}.png`, { type: 'image/png' });
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: shareText(), text: shareText() + '\n' + url() });
          } else {
            await navigator.share({ title: shareText(), text: shareText(), url: url() });
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
          toast('اشتراک‌گذاری ممکن نشد'); return;
        }
        break;
      }
    }
    track(name);
  }

  return { open, close, loadImage, dominantColor };
})();
