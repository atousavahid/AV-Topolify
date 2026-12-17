<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/includes/auth.php';
scan_music_folder();
$csrf = csrf_token();
$openTrack = ($tid = (int)($_GET['t'] ?? 0)) ? find_track($tid) : null;
$openCol = (!$openTrack && ($cid = (int)($_GET['c'] ?? 0))) ? find_collection($cid, true) : null;
$colTracks = $openCol ? collection_track_rows((int)$openCol['id']) : [];
if ($openCol && !$colTracks) $openCol = null;
if ($openTrack) {
    $canonical = track_page_url((int)$openTrack['id']);
    $pageTitle = $openTrack['title'] . ' — ' . $openTrack['artist'] . ' | ' . APP_NAME;
    $ogTitle   = $openTrack['title'] . ' — ' . $openTrack['artist'];
    $ogImage   = abs_url('api/share-image.php?id=' . (int)$openTrack['id'] . '&v=' . (int)$openTrack['art_v']);
    $desc      = '«' . $openTrack['title'] . '» از ' . $openTrack['artist'] . ' را در ' . APP_NAME . ' بشنو.';
    $robots    = INDEX_TRACK_PAGES ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';
    $ld = ['@context' => 'https://schema.org', '@type' => 'MusicRecording', 'name' => $openTrack['title'],
           'byArtist' => ['@type' => 'MusicGroup', 'name' => $openTrack['artist']], 'url' => $canonical, 'image' => $ogImage];
    if ($openTrack['album'] !== '') $ld['inAlbum'] = ['@type' => 'MusicAlbum', 'name' => $openTrack['album']];
    if ((int)$openTrack['duration'] > 0) $ld['duration'] = iso8601_duration((int)$openTrack['duration']);
} elseif ($openCol) {
    $canonical = collection_url((int)$openCol['id']);
    $pageTitle = $openCol['name'] . ' | ' . APP_NAME;
    $ogTitle   = $openCol['name'] . ' — پلی‌لیست تپلیفای';
    $ogImage   = abs_url('api/share-image.php?id=' . (int)$colTracks[0]['id'] . '&v=' . (int)$colTracks[0]['art_v']);
    $desc      = $openCol['description'] !== '' ? $openCol['description'] : 'پلی‌لیست «' . $openCol['name'] . '» با ' . count($colTracks) . ' آهنگ در ' . APP_NAME;
    $robots    = INDEX_TRACK_PAGES ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';
    $ld = ['@context' => 'https://schema.org', '@type' => 'MusicPlaylist', 'name' => $openCol['name'], 'numTracks' => count($colTracks), 'url' => $canonical, 'image' => $ogImage];
} else {
    $canonical = abs_url('index.php');
    $pageTitle = 'تپلیفای — پخش‌کننده موسیقی';
    $ogTitle   = $pageTitle;
    $ogImage   = abs_url('assets/img/og-default.png');
    $desc      = 'تپلیفای — پخش‌کننده‌ی موسیقی با پلی‌لیست، اکولایزر، پخش آفلاین و اشتراک‌گذاری آهنگ با بنر.';
    $robots    = 'index, follow, max-image-preview:large';
    $ld = ['@context' => 'https://schema.org', '@type' => 'WebApplication', 'name' => APP_NAME,
           'url' => $canonical, 'applicationCategory' => 'MultimediaApplication', 'inLanguage' => 'fa',
           'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'USD']];
}
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title><?= h($pageTitle) ?></title>
  <meta name="description" content="<?= h($desc) ?>">
  <meta name="theme-color" content="#0b0d10">
  <meta name="color-scheme" content="dark light">
  <meta name="csrf-token" content="<?= h($csrf) ?>">
  <meta name="robots" content="<?= h($robots) ?>">
<?php if ($openTrack): ?>  <meta name="open-track" content="<?= (int)$openTrack['id'] ?>">
<?php endif; ?>
<?php if ($openCol): ?>  <meta name="open-collection" content="<?= (int)$openCol['id'] ?>">
<?php endif; ?>
  <link rel="canonical" href="<?= h($canonical) ?>">
  <link rel="manifest" href="manifest.json">

  <meta property="og:site_name" content="<?= h(APP_NAME) ?>">
  <meta property="og:type" content="<?= $openTrack ? 'music.song' : ($openCol ? 'music.playlist' : 'website') ?>">
  <meta property="og:locale" content="fa_IR">
  <meta property="og:url" content="<?= h($canonical) ?>">
  <meta property="og:title" content="<?= h($ogTitle) ?>">
  <meta property="og:description" content="<?= h($desc) ?>">
  <meta property="og:image" content="<?= h($ogImage) ?>">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="<?= h($ogTitle) ?>">
<?php if ($openTrack): ?>  <meta property="og:audio" content="<?= h(abs_url('api/stream.php?id=' . (int)$openTrack['id'])) ?>">
  <meta property="og:audio:type" content="audio/mpeg">
<?php endif; ?>  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="<?= h($ogTitle) ?>">
  <meta name="twitter:description" content="<?= h($desc) ?>">
  <meta name="twitter:image" content="<?= h($ogImage) ?>">

  <link rel="stylesheet" href="<?= h(asset('assets/vendor/vazirmatn/vazirmatn.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/vendor/bootstrap/bootstrap.rtl.min.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/vendor/fontawesome/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/css/style.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/css/extras.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/css/animations.css')) ?>">
  <link rel="stylesheet" href="<?= h(asset('assets/css/modern.css')) ?>">
  <script src="<?= h(asset('assets/js/prefs.js')) ?>"></script>
  <link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="assets/img/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="icon" href="favicon.ico" sizes="48x48">
  <link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">

  <meta name="format-detection" content="telephone=no">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="application-name" content="<?= h(APP_NAME) ?>">
  <meta name="apple-mobile-web-app-title" content="<?= h(APP_NAME) ?>">
  <meta name="msapplication-TileColor" content="#12c9a4">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <script type="application/ld+json"><?= json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
</head>

<body>
  <a class="skip-link" href="#mainContent">پرش به محتوا</a>

  <div class="mobile-topbar d-lg-none">
    <button id="sidebarToggle" class="icon-btn" aria-label="باز کردن منو"><i class="fa-solid fa-bars" aria-hidden="true"></i></button>
    <a href="#/home" class="brand" aria-label="تپلیفای"><img class="brand-mark" src="assets/img/logo-mark.svg" width="32" height="32" alt=""><span class="brand-text"><b>تپلیفای</b></span></a>
    <button id="mobileSearchToggle" class="icon-btn" aria-label="جست‌وجو"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>
  </div>

  <div class="app-shell">

    <div class="sidebar-backdrop" id="sidebarBackdrop"></div>

    <aside class="sidebar" id="sidebar">
      <div class="sidebar-top">
        <a href="#/home" class="brand" aria-label="تپلیفای — خانه">
          <img class="brand-mark" src="assets/img/logo-mark.svg" width="42" height="42" alt="">
          <span class="brand-text"><b>تپلیفای</b><small>TOPOLIFY</small></span>
        </a>
        <button class="icon-btn d-lg-none" id="sidebarCloseBtn" title="بستن منو" aria-label="بستن منو"><i
            class="fa-solid fa-xmark"></i></button>
      </div>

      <nav class="nav-main">
        <a href="#/home" class="nav-link active" data-view="home"><i class="fa-solid fa-house" aria-hidden="true"></i> خانه</a>
        <a href="#/search" class="nav-link" data-view="search"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i> جست‌وجو</a>
        <a href="#/local" class="nav-link" data-view="local"><i class="fa-solid fa-mobile-screen-button" aria-hidden="true"></i> دستگاه من</a>
        <a href="#/settings" class="nav-link" data-view="settings"><i class="fa-solid fa-sliders" aria-hidden="true"></i> تنظیمات</a>
      </nav>

      <div class="nav-library nav-collections d-none" id="collectionsNav">
        <div class="nav-library-head"><span><i class="fa-solid fa-layer-group" aria-hidden="true"></i> منتخب‌های تپلیفای</span></div>
        <div id="collectionList" class="playlist-list"></div>
      </div>
      <div class="nav-library">
        <div class="nav-library-head">
          <span><i class="fa-solid fa-book-bookmark" aria-hidden="true"></i> کتابخانه‌ی تو</span>
          <button class="icon-btn" id="createPlaylistBtn" title="ساخت پلی‌لیست جدید" aria-label="ساخت پلی‌لیست جدید"><i
              class="fa-solid fa-plus"></i></button>
        </div>
        <a href="#/liked" class="nav-link" data-view="liked"><i class="fa-solid fa-heart" aria-hidden="true"></i> آهنگ‌های پسندیده</a>
        <a href="#/cache" class="nav-link" data-view="cache"><i class="fa-solid fa-database" aria-hidden="true"></i> دانلودشده / کش</a>
        <div id="playlistList" class="playlist-list"></div>
      </div>
    </aside>

    <main class="main-content" id="mainContent" tabindex="-1">
      <header class="content-header" id="contentHeader">
        <div class="search-box" id="searchBox">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <input type="search" id="searchInput" placeholder="جست‌وجوی آهنگ یا خواننده" aria-label="جست‌وجو">
        </div>
      </header>

      <div id="view-home" class="view">
        <header class="home-hero" id="homeHero">
          <div class="hero-text">
            <span class="hero-eyebrow" id="heroEyebrow">خوش اومدی</span>
            <h1 class="hero-title">امروز چی <span class="grad-text">گوش بدیم؟</span></h1>
            <p class="hero-sub" id="heroSub"></p>
            <div class="hero-actions">
              <button type="button" class="btn-grad" id="heroPlayAll"><i class="fa-solid fa-play" aria-hidden="true"></i> پخش همه</button>
              <button type="button" class="btn-glass" id="heroShuffle"><i class="fa-solid fa-shuffle" aria-hidden="true"></i> پخش تصادفی</button>
            </div>
          </div>
          <button type="button" class="hero-continue d-none" id="heroContinue" aria-label="ادامه‌ی پخش">
            <img id="heroContinueArt" src="assets/img/default-art.svg" alt="">
            <span class="hc-text"><small>ادامه‌ی پخش</small><strong id="heroContinueTitle"></strong><span id="heroContinueArtist"></span></span>
            <span class="hc-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span>
          </button>
        </header>

        <section id="quickSection" class="d-none"><div id="quickGrid" class="quick-grid"></div></section>

        <section id="collectionsSection" class="home-section d-none">
          <div class="section-head"><h2>گروه‌ها و پلی‌لیست‌های تپلیفای</h2></div>
          <div id="collectionRail" class="rail"></div>
        </section>
        <section id="recentSection" class="home-section d-none">
          <div class="section-head"><h2>اخیراً پخش‌شده</h2></div>
          <div id="recentGrid" class="rail"></div>
        </section>
        <section id="newSection" class="home-section d-none">
          <div class="section-head"><h2>تازه‌ها</h2></div>
          <div id="newRail" class="rail"></div>
        </section>
        <section id="topSection" class="home-section d-none">
          <div class="section-head"><h2>پرپخش‌ترین‌ها</h2></div>
          <div id="topRail" class="rail"></div>
        </section>

        <section class="home-section">
          <div class="section-head">
            <h2>همه‌ی آهنگ‌ها <span class="count-badge" id="trackCount"></span></h2>
            <div class="chips" id="sortChips" role="group" aria-label="مرتب‌سازی">
              <button type="button" class="chip active" data-sort="new">جدیدترین</button>
              <button type="button" class="chip" data-sort="plays">پرپخش</button>
              <button type="button" class="chip" data-sort="az">الفبا</button>
              <button type="button" class="chip" data-sort="artist">خواننده</button>
            </div>
          </div>
          <div id="trackGrid" class="track-grid">
<?php for ($i = 0; $i < 8; $i++): ?>            <div class="skeleton-card" aria-hidden="true"><span class="sk-art"></span><span class="sk-line"></span><span class="sk-line short"></span></div>
<?php endfor; ?>          </div>
        </section>
      </div>

      <div id="view-track" class="view d-none"></div>
      <div id="view-collection" class="view d-none"></div>

      <div id="view-search" class="view d-none">
        <h1 class="view-title">جست‌وجو</h1>
        <div id="searchResults" class="track-list"></div>
      </div>

      <div id="view-local" class="view d-none">
        <h1 class="view-title">دستگاه من</h1>
        <p class="view-sub">پخش موسیقی مستقیم از گوشی یا کامپیوترت — چیزی از مرورگرت خارج نمی‌شود.</p>
        <label class="upload-drop" for="localFileInput">
          <i class="fa-solid fa-file-arrow-up" aria-hidden="true"></i>
          <span>برای انتخاب فایل صوتی از دستگاه ضربه بزن</span>
          <input type="file" id="localFileInput" accept="audio/*" multiple hidden>
        </label>
        <div id="localTrackList" class="track-list mt-3"></div>
      </div>

      <div id="view-liked" class="view d-none">
        <h1 class="view-title"><i class="fa-solid fa-heart" style="color:var(--accent)"></i> آهنگ‌های پسندیده</h1>
        <div id="likedList" class="track-list"></div>
      </div>

      <div id="view-cache" class="view d-none">
        <h1 class="view-title">دانلودشده / کش</h1>
        <p class="view-sub">آهنگ‌هایی که پخش کرده‌ای در همین مرورگر کش می‌شوند تا دفعه‌ی بعد فوری پخش شوند.</p>
        <div class="cache-summary">
          <span id="cacheSize">۰ مگابایت استفاده‌شده</span>
          <button id="clearCacheBtn" class="btn-pill btn-danger-pill"><i class="fa-solid fa-trash" aria-hidden="true"></i> پاک‌کردن کل کش</button>
        </div>
        <div id="cacheList" class="track-list mt-2"></div>
      </div>

      <div id="view-playlist" class="view d-none">
        <div class="playlist-header">
          <div class="playlist-cover"><i class="fa-solid fa-music" aria-hidden="true"></i></div>
          <div>
            <span class="eyebrow">پلی‌لیست</span>
            <h1 id="playlistTitle" class="view-title mb-1"></h1>
            <p class="view-sub" id="playlistMeta"></p>
            <div class="playlist-actions">
              <button type="button" class="btn-pill" id="playlistRenameBtn"><i class="fa-solid fa-pen" aria-hidden="true"></i> تغییر نام</button>
              <button type="button" class="btn-pill btn-danger-pill" id="playlistDeleteBtn"><i class="fa-solid fa-trash" aria-hidden="true"></i> حذف پلی‌لیست</button>
            </div>
          </div>
        </div>
        <div id="playlistTrackList" class="track-list"></div>
      </div>

      <div id="view-settings" class="view d-none">
        <h1 class="view-title">تنظیمات</h1>
        <p class="view-sub">صدا رو تنظیم کن، تایمر خواب بذار و پخش‌کننده رو مدیریت کن.</p>

        <div class="settings-card">
          <h2><i class="fa-solid fa-palette" aria-hidden="true"></i> ظاهر برنامه</h2>
          <p class="view-sub">تم و رنگ اصلی — روی همین دستگاه ذخیره می‌شه.</p>
          <div class="seg" id="themeSeg" role="radiogroup" aria-label="تم">
            <button type="button" role="radio" data-theme-opt="auto"><i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i> خودکار</button>
            <button type="button" role="radio" data-theme-opt="dark"><i class="fa-solid fa-moon" aria-hidden="true"></i> تیره</button>
            <button type="button" role="radio" data-theme-opt="black"><i class="fa-solid fa-circle" aria-hidden="true"></i> مشکی</button>
            <button type="button" role="radio" data-theme-opt="light"><i class="fa-solid fa-sun" aria-hidden="true"></i> روشن</button>
          </div>
          <div class="swatches" id="accentSwatches" role="radiogroup" aria-label="رنگ اصلی">
            <button type="button" role="radio" data-accent-opt="green" style="--sw:#22d36b" aria-label="سبز"></button>
            <button type="button" role="radio" data-accent-opt="blue" style="--sw:#3b9dff" aria-label="آبی"></button>
            <button type="button" role="radio" data-accent-opt="violet" style="--sw:#9b7bff" aria-label="بنفش"></button>
            <button type="button" role="radio" data-accent-opt="pink" style="--sw:#ff5fa8" aria-label="صورتی"></button>
            <button type="button" role="radio" data-accent-opt="orange" style="--sw:#ff9a3d" aria-label="نارنجی"></button>
            <button type="button" role="radio" data-accent-opt="red" style="--sw:#ff5a5f" aria-label="قرمز"></button>
          </div>
        </div>

        <div class="settings-card">
          <div class="settings-card-head">
            <h2><i class="fa-solid fa-sliders" aria-hidden="true"></i> اکولایزر</h2>
            <select id="eqPreset" class="settings-select">
              <option value="flat">صاف (پیش‌فرض)</option>
              <option value="bass">تقویت بیس</option>
              <option value="treble">تقویت زیر</option>
              <option value="vocal">تقویت صدای خواننده</option>
              <option value="pop">پاپ</option>
              <option value="rock">راک</option>
              <option value="custom">سفارشی</option>
            </select>
          </div>
          <div class="eq-bands" id="eqBands"></div>
          <button class="btn-pill" id="eqResetBtn"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> بازگشت به حالت صاف</button>
          <p class="view-sub settings-hint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> نکته: وقتی اکولایزر روی «صاف» باشه، پخش با خاموش شدن صفحه‌ی گوشی ادامه پیدا می‌کنه. با اکولایزر فعال (یا ویژوالایزر روشن) بعضی گوشی‌ها پخش رو هنگام خاموشی صفحه قطع می‌کنن.</p>
        </div>

        <div class="settings-card">
          <h2><i class="fa-solid fa-wave-square" aria-hidden="true"></i> ویژوالایزر</h2>
          <label class="settings-toggle">
            <input type="checkbox" id="visualizerToggle">
            <span>نمایش نمودار صوتی کوچک در نوار پخش‌کننده</span>
          </label>
        </div>

        <div class="settings-card">
          <h2><i class="fa-solid fa-gear" aria-hidden="true"></i> پخش‌کننده</h2>
          <label class="settings-toggle">
            <input type="checkbox" id="resumeToggle">
            <span>ادامه از آخرین آهنگ و ثانیه‌ی قبلی هنگام باز کردن برنامه</span>
          </label>
          <label class="settings-toggle">
            <input type="checkbox" id="reduceMotionToggle">
            <span>انیمیشن‌های ساده‌تر (پیش‌فرض خاموش؛ همه‌ی انیمیشن‌ها همیشه فعال‌اند)</span>
          </label>
          <p class="view-sub settings-hint"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> صدا، حالت تصادفی و تکرار، سرعت پخش، اکولایزر و بقیه‌ی تنظیمات خودکار روی همین دستگاه ذخیره می‌شن.</p>
          <div class="settings-actions">
            <button class="btn-pill" id="installBtn" hidden><i class="fa-solid fa-download" aria-hidden="true"></i> نصب برنامه روی دستگاه</button>
            <button class="btn-pill btn-danger-pill" id="resetSettingsBtn"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> بازنشانی همه‌ی تنظیمات</button>
          </div>
        </div>

        <div class="settings-card">
          <h2><i class="fa-solid fa-moon" aria-hidden="true"></i> تایمر خواب</h2>
          <p class="view-sub" style="margin-bottom:12px">پس از مدت مشخص، پخش به‌طور خودکار متوقف شود.</p>
          <div class="sleep-timer-row">
            <select id="sleepTimerSelect" class="settings-select">
              <option value="0">خاموش</option>
              <option value="10">۱۰ دقیقه</option>
              <option value="20">۲۰ دقیقه</option>
              <option value="30">۳۰ دقیقه</option>
              <option value="45">۴۵ دقیقه</option>
              <option value="60">۶۰ دقیقه</option>
            </select>
            <span id="sleepTimerStatus" class="view-sub"></span>
          </div>
        </div>

        <div class="settings-card">
          <h2><i class="fa-solid fa-keyboard" aria-hidden="true"></i> میان‌برهای صفحه‌کلید</h2>
          <div class="shortcuts-grid">
            <div><kbd>Space</kbd> پخش / توقف</div>
            <div><kbd>&larr;</kbd> / <kbd>&rarr;</kbd> پرش ۵ ثانیه‌ای</div>
            <div><kbd>&uarr;</kbd> / <kbd>&darr;</kbd> تنظیم صدا</div>
            <div><kbd>N</kbd> آهنگ بعدی</div>
            <div><kbd>P</kbd> آهنگ قبلی</div>
            <div><kbd>L</kbd> پسندیدن آهنگ فعلی</div>
            <div><kbd>M</kbd> قطع / وصل صدا</div>
            <div><kbd>S</kbd> اشتراک‌گذاری آهنگ فعلی</div>
          </div>
        </div>
      </div>
    </main>
  </div>

  <div class="queue-panel d-none" id="queuePanel">
    <div class="queue-panel-head">
      <h3><i class="fa-solid fa-list" aria-hidden="true"></i> بعدی در صف</h3>
      <button class="icon-btn" id="queueCloseBtn"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </div>
    <div id="queueList" class="track-list"></div>
  </div>

  <nav class="tabbar" id="tabbar" aria-label="ناوبری اصلی">
    <a href="#/home" class="tab-link active" data-view="home"><i class="fa-solid fa-house" aria-hidden="true"></i><span>خانه</span></a>
    <a href="#/search" class="tab-link" data-view="search"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><span>جست‌وجو</span></a>
    <a href="#/liked" class="tab-link" data-view="liked"><i class="fa-solid fa-heart" aria-hidden="true"></i><span>پسندیده‌ها</span></a>
    <button type="button" class="tab-link" id="tabLibrary"><i class="fa-solid fa-layer-group" aria-hidden="true"></i><span>کتابخانه</span></button>
  </nav>

  <footer class="player-bar" id="playerBar">
    <div class="player-track-info">
      <a href="#" class="player-open-track" id="playerOpenTrack" title="باز کردن صفحه‌ی آهنگ" aria-label="باز کردن صفحه‌ی آهنگ">
        <div class="player-art-wrap">
          <img id="playerArt" src="assets/img/default-art.svg" alt="">
          <canvas id="visualizerCanvas" class="visualizer-canvas d-none" width="56" height="56"></canvas>
        </div>
        <div class="player-track-text">
          <span id="playerTitle" class="track-title">چیزی در حال پخش نیست</span>
          <span id="playerArtist" class="track-artist">یک آهنگ انتخاب کن</span>
        </div>
      </a>
      <button class="icon-btn like-btn" id="playerLikeBtn" title="پسندیدن" aria-label="پسندیدن"><i class="fa-regular fa-heart" aria-hidden="true"></i></button>
      <button class="icon-btn" id="playerShareBtn" title="اشتراک‌گذاری آهنگ" aria-label="اشتراک‌گذاری آهنگ"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
    </div>

    <div class="player-controls">
      <div class="player-buttons">
        <button class="icon-btn" id="shuffleBtn" title="پخش تصادفی" aria-label="پخش تصادفی"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button>
        <button class="icon-btn" id="prevBtn" title="قبلی" aria-label="قبلی"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
        <button class="icon-btn play-btn" id="playBtn" title="پخش" aria-label="پخش"><i class="fa-solid fa-play" aria-hidden="true"></i></button>
        <button class="icon-btn" id="nextBtn" title="بعدی" aria-label="بعدی"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
        <button class="icon-btn" id="repeatBtn" title="تکرار" aria-label="تکرار"><i class="fa-solid fa-repeat" aria-hidden="true"></i></button>
      </div>
      <div class="player-seek">
        <span id="currentTime" class="time" dir="ltr">0:00</span>
        <input type="range" id="seekBar" min="0" max="100" value="0" aria-label="پیشروی">
        <span id="durationTime" class="time" dir="ltr">0:00</span>
      </div>
    </div>

    <div class="player-extra">
      <button class="icon-btn" id="expandPlayerBtn" title="پخش‌کننده تمام‌صفحه" aria-label="پخش‌کننده تمام‌صفحه"><i class="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i></button>
      <button class="icon-btn" id="queueToggleBtn" title="صف پخش" aria-label="صف پخش"><i class="fa-solid fa-list" aria-hidden="true"></i></button>
      <button class="icon-btn" id="cacheStatusBtn" title="ذخیره‌شده برای پخش آفلاین" aria-label="ذخیره‌شده برای پخش آفلاین"><i
          class="fa-solid fa-circle-check"></i></button>
      <i class="fa-solid fa-volume-high" aria-hidden="true"></i>
      <input type="range" id="volumeBar" min="0" max="100" value="80" aria-label="میزان صدا">
    </div>
  </footer>

  <audio id="audioEl" preload="none"></audio>

  <div class="modal-backdrop d-none" id="modalBackdrop">
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="newPlaylistTitle">
      <h3 id="newPlaylistTitle">پلی‌لیست جدید</h3>
      <input type="text" id="newPlaylistName" placeholder="نام پلی‌لیست" maxlength="60">
      <div class="modal-actions">
        <button class="btn-pill" id="cancelPlaylistBtn">انصراف</button>
        <button class="btn-pill btn-accent-pill" id="savePlaylistBtn">ساخت</button>
      </div>
    </div>
  </div>

  <div class="full-player" id="fullPlayer" hidden role="dialog" aria-modal="true" aria-label="پخش‌کننده تمام‌صفحه">
    <div class="fp-bg" aria-hidden="true"><span class="fp-blob fp-blob-a"></span><span class="fp-blob fp-blob-b"></span></div>
    <div class="fp-inner">
      <header class="fp-top">
        <button type="button" class="fp-icon" id="fpClose" aria-label="بستن"><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
        <div class="fp-top-title"><span>در حال پخش</span><strong id="fpContext"></strong></div>
        <button type="button" class="fp-icon" id="fpQueue" aria-label="صف پخش"><i class="fa-solid fa-list" aria-hidden="true"></i></button>
      </header>
      <div class="fp-cover-wrap"><span class="fp-ring"></span><span class="fp-ring fp-ring-2"></span><img id="fpCover" class="fp-cover" src="assets/img/default-art.svg" alt=""></div>
      <div class="fp-meta">
        <div class="fp-meta-text"><h2 id="fpTitle"></h2><p id="fpArtist"></p></div>
        <span class="eq-bars fp-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <button type="button" class="fp-icon" id="fpLike" aria-label="پسندیدن" aria-pressed="false"><i class="fa-regular fa-heart" aria-hidden="true"></i></button>
      </div>
      <div class="fp-seek">
        <input type="range" id="fpSeek" min="0" max="100" value="0" aria-label="پیشروی">
        <div class="fp-times"><span id="fpCur">0:00</span><span id="fpDur">0:00</span></div>
      </div>
      <div class="fp-controls">
        <button type="button" class="fp-icon" id="fpShuffle" aria-label="پخش تصادفی" aria-pressed="false"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button>
        <button type="button" class="fp-icon fp-big" id="fpPrev" aria-label="قبلی"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
        <button type="button" class="fp-play" id="fpPlay" aria-label="پخش"><i class="fa-solid fa-play" aria-hidden="true"></i></button>
        <button type="button" class="fp-icon fp-big" id="fpNext" aria-label="بعدی"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
        <button type="button" class="fp-icon" id="fpRepeat" aria-label="تکرار" aria-pressed="false"><i class="fa-solid fa-repeat" aria-hidden="true"></i></button>
      </div>
      <div class="fp-bottom">
        <button type="button" class="fp-chip" id="fpSpeed" aria-label="سرعت پخش">1×</button>
        <button type="button" class="fp-chip" id="fpSong"><i class="fa-solid fa-align-center" aria-hidden="true"></i> ترانه و جزئیات</button>
        <button type="button" class="fp-chip" id="fpShare"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> اشتراک</button>
      </div>
    </div>
  </div>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>

  <script src="<?= h(asset('assets/js/idb.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/cache.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/player.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/eq.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/library.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/share.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/fullplayer.js')) ?>"></script>
  <script src="<?= h(asset('assets/js/app.js')) ?>" defer></script>
</body>

</html>
