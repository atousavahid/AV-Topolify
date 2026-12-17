<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';
require_admin();
scan_music_folder();

$tracks = db()->query("SELECT * FROM tracks ORDER BY created_at DESC")->fetchAll(PDO::FETCH_ASSOC);
$totalSize = array_sum(array_column($tracks, 'filesize'));
$totalPlays = array_sum(array_column($tracks, 'plays'));
$collections = collections_overview(false);
$tracksJson = json_encode(array_map(fn($t) => ['id' => (int)$t['id'], 'title' => $t['title'], 'artist' => $t['artist']], $tracks), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
$totalShares = (int)db()->query("SELECT COALESCE(SUM(shares),0) FROM tracks")->fetchColumn();
$topTrack = db()->query("SELECT title, artist, plays FROM tracks WHERE plays > 0 ORDER BY plays DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
$csrf = csrf_token();
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>پنل مدیریت — <?= h(APP_NAME) ?></title>
<meta name="csrf-token" content="<?= h($csrf) ?>">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/animations.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/modern.css')) ?>">
<script src="<?= h('../' . asset('assets/js/prefs.js')) ?>"></script>
<link rel="stylesheet" href="<?= h('../' . asset('assets/vendor/vazirmatn/vazirmatn.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/vendor/fontawesome/css/all.min.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/vendor/bootstrap/bootstrap.rtl.min.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/style.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/admin.css')) ?>">
</head>
<body class="admin-body">
<div class="admin-shell">
  <header class="admin-header">
    <div class="brand"><img class="brand-mark" src="../assets/img/logo-mark.svg" width="34" height="34" alt=""> <span class="brand-text"><b>پنل مدیریت تپلیفای</b></span></div>
    <div class="admin-header-actions">
      <a href="../index.php" class="btn-pill"><i class="fa-solid fa-arrow-right"></i> مشاهده سایت</a>
      <button class="btn-pill" id="passwordBtn"><i class="fa-solid fa-key"></i> تغییر رمز</button>
      <a href="logout.php?csrf=<?= h($csrf) ?>" class="btn-pill btn-danger-pill"><i class="fa-solid fa-right-from-bracket"></i> خروج</a>
    </div>
  </header>

  <section class="admin-stats">
    <div class="stat-card"><span class="stat-icon"><i class="fa-solid fa-music"></i></span><span class="stat-num"><?= count($tracks) ?></span><span class="stat-label">تعداد آهنگ‌ها</span></div>
    <div class="stat-card"><span class="stat-icon"><i class="fa-solid fa-database"></i></span><span class="stat-num"><?= human_filesize($totalSize) ?></span><span class="stat-label">حجم کتابخانه</span></div>
    <div class="stat-card"><span class="stat-icon"><i class="fa-solid fa-play"></i></span><span class="stat-num"><?= (int)$totalPlays ?></span><span class="stat-label">مجموع پخش‌ها</span></div>
    <div class="stat-card"><span class="stat-icon"><i class="fa-solid fa-share-nodes"></i></span><span class="stat-num"><?= $totalShares ?></span><span class="stat-label">اشتراک‌گذاری‌ها</span></div>
    <div class="stat-card"><span class="stat-icon"><i class="fa-solid fa-fire"></i></span><span class="stat-num" style="font-size:1rem"><?= $topTrack ? h($topTrack['title']) : '—' ?></span><span class="stat-label"><?= $topTrack ? 'محبوب‌ترین آهنگ (' . (int)$topTrack['plays'] . ' پخش)' : 'هنوز آماری نیست' ?></span></div>
  </section>

  <section class="admin-upload">
    <h2><i class="fa-solid fa-cloud-arrow-up"></i> آپلود موسیقی</h2>
    <p class="view-sub">فرمت‌های مجاز: mp3, ogg, wav, m4a, flac — حداکثر <?= human_filesize(MAX_UPLOAD_BYTES) ?> برای هر فایل</p>
    <label class="upload-drop" for="adminFileInput">
      <i class="fa-solid fa-cloud-arrow-up"></i>
      <span>فایل‌های صوتی را اینجا رها کنید یا برای انتخاب ضربه بزنید</span>
      <input type="file" id="adminFileInput" accept=".mp3,.ogg,.wav,.m4a,.flac" multiple hidden>
    </label>
    <div id="uploadProgress" class="upload-progress"></div>
  </section>

  <section class="admin-collections">
    <div class="admin-tracks-head">
      <h2><i class="fa-solid fa-layer-group"></i> گروه‌ها و پلی‌لیست‌های پیش‌فرض (<span id="collectionCount"><?= count($collections) ?></span>)</h2>
      <button class="btn-pill btn-accent-pill" id="newCollectionBtn"><i class="fa-solid fa-plus"></i> گروه جدید</button>
    </div>
    <p class="admin-note">گروه‌ها برای همه‌ی بازدیدکننده‌ها در صفحه‌ی اصلی و منوی کناری نمایش داده می‌شن. گروهِ پنهان یا بدون آهنگ برای بازدیدکننده‌ها دیده نمی‌شه.</p>
    <div id="collectionList" class="collection-admin-list">
      <?php foreach ($collections as $c): ?>
      <div class="collection-admin-row <?= $c['is_published'] ? '' : 'is-hidden' ?>" data-id="<?= (int)$c['id'] ?>">
        <div class="ca-covers ca-n<?= min(4, count($c['covers'])) ?>">
          <?php foreach (array_slice($c['covers'], 0, 4) as $src): ?><img src="../<?= h($src) ?>" alt="" loading="lazy"><?php endforeach; ?>
          <?php if (!$c['covers']): ?><i class="fa-solid fa-layer-group"></i><?php endif; ?>
        </div>
        <div class="ca-info">
          <strong><?= h($c['name']) ?></strong>
          <span><?= (int)$c['track_count'] ?> آهنگ · <?= $c['is_published'] ? 'منتشر شده' : 'پنهان' ?><?= ($c['is_published'] && !$c['track_count']) ? ' (خالی — دیده نمی‌شه)' : '' ?></span>
        </div>
        <div class="ca-actions">
          <button data-act="up" title="انتقال به بالا" aria-label="انتقال به بالا"><i class="fa-solid fa-arrow-up"></i></button>
          <button data-act="down" title="انتقال به پایین" aria-label="انتقال به پایین"><i class="fa-solid fa-arrow-down"></i></button>
          <button data-act="toggle" title="<?= $c['is_published'] ? 'پنهان کردن' : 'انتشار' ?>" aria-label="نمایش/پنهان"><i class="fa-solid <?= $c['is_published'] ? 'fa-eye' : 'fa-eye-slash' ?>"></i></button>
          <button data-act="edit" title="ویرایش گروه و آهنگ‌ها" aria-label="ویرایش"><i class="fa-solid fa-pen"></i></button>
          <button data-act="delete" title="حذف گروه" aria-label="حذف"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
      <?php endforeach; ?>
      <?php if (!$collections): ?><p class="empty-hint" id="noCollectionsHint">هنوز گروهی نساخته‌ای — «گروه جدید» رو بزن و چند آهنگ انتخاب کن.</p><?php endif; ?>
    </div>
  </section>

  <section class="admin-tracks">
    <div class="admin-tracks-head">
      <h2>کتابخانه (<span id="trackCount"><?= count($tracks) ?></span>)</h2>
      <div class="admin-tracks-tools">
        <div class="admin-search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" id="adminSearchInput" placeholder="جست‌وجو در عنوان یا خواننده…">
        </div>
        <button class="btn-pill d-none" id="bulkCollectionBtn"><i class="fa-solid fa-layer-group"></i> افزودن به گروه… (<span id="bulkColCount">0</span>)</button>
        <button class="btn-pill btn-danger-pill d-none" id="bulkDeleteBtn"><i class="fa-solid fa-trash"></i> حذف انتخاب‌شده‌ها (<span id="bulkCount">0</span>)</button>
      </div>
    </div>

    <div class="admin-table">
      <div class="admin-table-head">
        <span class="col-check"><input type="checkbox" id="selectAllCheck" title="انتخاب همه"></span>
        <span class="sortable" data-sort="title">عنوان <i class="fa-solid fa-sort"></i></span>
        <span class="sortable" data-sort="artist">خواننده <i class="fa-solid fa-sort"></i></span>
        <span class="sortable" data-sort="duration">مدت <i class="fa-solid fa-sort"></i></span>
        <span class="sortable" data-sort="filesize">حجم <i class="fa-solid fa-sort"></i></span>
        <span class="sortable" data-sort="plays">پخش <i class="fa-solid fa-sort"></i></span>
        <span>عملیات</span>
      </div>
      <div id="adminTrackList">
        <?php foreach ($tracks as $t): ?>
        <div class="admin-table-row" data-id="<?= (int)$t['id'] ?>"
             data-title="<?= h(mb_strtolower($t['title'])) ?>"
             data-artist="<?= h(mb_strtolower($t['artist'])) ?>"
             data-album="<?= h($t['album']) ?>"
             data-duration="<?= (int)$t['duration'] ?>"
             data-filesize="<?= (int)$t['filesize'] ?>"
             data-plays="<?= (int)$t['plays'] ?>">
          <span class="col-check"><input type="checkbox" class="row-check"></span>
          <span class="col-title" title="<?= h($t['title']) ?>"><?= h($t['title']) ?></span>
          <span title="<?= h($t['artist']) ?>"><?= h($t['artist']) ?></span>
          <span dir="ltr" class="col-meta"><?= format_duration((int)$t['duration']) ?></span>
          <span class="col-meta"><?= human_filesize((int)$t['filesize']) ?></span>
          <span class="col-meta"><?= (int)$t['plays'] ?></span>
          <span class="row-actions">
            <button class="edit-track-btn" data-id="<?= (int)$t['id'] ?>" title="ویرایش"><i class="fa-solid fa-pen"></i></button>
            <button class="delete-track-btn" data-id="<?= (int)$t['id'] ?>" title="حذف"><i class="fa-solid fa-trash"></i></button>
          </span>
        </div>
        <?php endforeach; ?>
      </div>
      <?php if (!$tracks): ?><p class="empty-hint">هنوز آهنگی نیست — از بالا آپلود کنید.</p><?php endif; ?>
      <p id="noResultsHint" class="empty-hint d-none">نتیجه‌ای برای این جست‌وجو پیدا نشد.</p>
    </div>
  </section>
</div>

<script type="application/json" id="tracksJson"><?= $tracksJson ?></script>

<div class="modal-backdrop d-none" id="collectionModalBackdrop">
  <div class="modal-box modal-wide" role="dialog" aria-modal="true" aria-labelledby="collectionModalTitle">
    <h3 id="collectionModalTitle">گروه جدید</h3>
    <input type="hidden" id="colId">
    <label class="modal-label">نام گروه
      <input type="text" id="colName" maxlength="80" placeholder="مثلاً: آرام‌بخش، ورزش، بهترین‌های ۱۴۰۴…">
    </label>
    <label class="modal-label">توضیح (اختیاری)
      <textarea id="colDesc" rows="2" maxlength="400" style="width:100%;resize:vertical" placeholder="یک جمله درباره‌ی این گروه"></textarea>
    </label>
    <label class="settings-toggle"><input type="checkbox" id="colPublished" checked> <span>منتشر شده (برای همه نمایش داده بشه)</span></label>
    <div class="col-picker">
      <div class="col-pane">
        <div class="col-pane-head"><strong>همه‌ی آهنگ‌ها</strong><input type="search" id="colSearch" placeholder="جست‌وجو…"></div>
        <div id="colAll" class="col-list"></div>
      </div>
      <div class="col-pane">
        <div class="col-pane-head"><strong>آهنگ‌های گروه (<span id="colSelCount">0</span>)</strong><button type="button" class="btn-pill btn-sm" id="colClear">پاک کردن</button></div>
        <div id="colSel" class="col-list"></div>
      </div>
    </div>
    <div id="colError" class="admin-alert d-none"></div>
    <div class="modal-actions">
      <button class="btn-pill" id="colCancelBtn">انصراف</button>
      <button class="btn-pill btn-accent-pill" id="colSaveBtn">ذخیره</button>
    </div>
  </div>
</div>

<div class="modal-backdrop d-none" id="bulkColBackdrop">
  <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="bulkColTitle">
    <h3 id="bulkColTitle">افزودن آهنگ‌های انتخاب‌شده به گروه</h3>
    <label class="modal-label">گروه
      <select id="bulkColSelect" class="settings-select"></select>
    </label>
    <label class="modal-label d-none" id="bulkColNewWrap">نام گروه جدید
      <input type="text" id="bulkColNewName" maxlength="80">
    </label>
    <div id="bulkColError" class="admin-alert d-none"></div>
    <div class="modal-actions">
      <button class="btn-pill" id="bulkColCancel">انصراف</button>
      <button class="btn-pill btn-accent-pill" id="bulkColSave">افزودن</button>
    </div>
  </div>
</div>

<div class="modal-backdrop d-none" id="editModalBackdrop">
  <div class="modal-box">
    <h3><i class="fa-solid fa-pen"></i> ویرایش آهنگ</h3>
    <input type="hidden" id="editTrackId">
    <label class="modal-label">عنوان
      <input type="text" id="editTitle" maxlength="200">
    </label>
    <label class="modal-label">خواننده
      <input type="text" id="editArtist" maxlength="200">
    </label>
    <label class="modal-label">آلبوم
      <input type="text" id="editAlbum" maxlength="200">
    </label>
    <label class="modal-label">متن ترانه (اختیاری — متن ساده یا LRC مثل <code dir="ltr">[00:12.50] متن</code> برای نمایش همگام)
      <textarea id="editLyrics" rows="7" maxlength="30000" placeholder="متن ترانه…" style="width:100%;resize:vertical"></textarea>
    </label>
    <label class="modal-label">کاور جدید (اختیاری)
      <input type="file" id="editArtFile" accept="image/png,image/jpeg,image/webp">
    </label>
    <div id="editError" class="admin-alert d-none"></div>
    <div class="modal-actions">
      <button class="btn-pill" id="editCancelBtn">انصراف</button>
      <button class="btn-pill btn-accent-pill" id="editSaveBtn">ذخیره</button>
    </div>
  </div>
</div>

<div class="modal-backdrop d-none" id="pwModalBackdrop">
  <div class="modal-box">
    <h3><i class="fa-solid fa-key"></i> تغییر رمز عبور ادمین</h3>
    <label class="modal-label">رمز فعلی
      <input type="password" id="currentPw" autocomplete="current-password">
    </label>
    <label class="modal-label">رمز جدید (حداقل ۱۰ کاراکتر)
      <input type="password" id="newPw" autocomplete="new-password">
    </label>
    <div id="pwError" class="admin-alert d-none"></div>
    <div class="modal-actions">
      <button class="btn-pill" id="pwCancelBtn">انصراف</button>
      <button class="btn-pill btn-accent-pill" id="pwSaveBtn">ذخیره</button>
    </div>
  </div>
</div>

<div id="toast" class="toast"></div>
<script src="<?= h('../' . asset('assets/js/admin.js')) ?>"></script>
<script src="<?= h('../' . asset('assets/js/admin-collections.js')) ?>"></script>
</body>
</html>
