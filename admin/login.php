<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

$error = '';
$success = isset($_GET['pwchanged']) ? 'رمز عبور با موفقیت تغییر کرد. با رمز جدید وارد شو.' : '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username'] ?? '');
    $identifier = login_identifier($username);
    $lockedFor = login_is_locked($identifier);

    if (!csrf_valid($_POST['csrf'] ?? null)) {
        $error = 'نشست منقضی شده. صفحه را تازه‌سازی کن و دوباره تلاش کن.';
    } elseif ($lockedFor > 0) {
        $error = 'به دلیل تلاش‌های ناموفق زیاد، ورود موقتاً قفل شده. حدود ' . ceil($lockedFor / 60) . ' دقیقه دیگر دوباره تلاش کنید.';
    } elseif (admin_login($username, $_POST['password'] ?? '')) {
        login_clear_failures($identifier);
        header('Location: index.php');
        exit;
    } else {
        login_record_failure($identifier);
        $error = 'نام کاربری یا رمز عبور اشتباه است.';
    }
}
if (is_admin()) { header('Location: index.php'); exit; }
$csrf = csrf_token();
$hasInitialPw = is_file(DATA_DIR . '/INITIAL_ADMIN_PASSWORD.txt');
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ورود ادمین — <?= h(APP_NAME) ?></title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/animations.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/modern.css')) ?>">
<script src="<?= h('../' . asset('assets/js/prefs.js')) ?>"></script>
<link rel="stylesheet" href="<?= h('../' . asset('assets/vendor/vazirmatn/vazirmatn.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/vendor/fontawesome/css/all.min.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/style.css')) ?>">
<link rel="stylesheet" href="<?= h('../' . asset('assets/css/admin.css')) ?>">
</head>
<body class="admin-body login-body">
  <form class="login-card" method="post" autocomplete="off">
    <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
    <div class="brand mb-3"><img class="brand-mark" src="../assets/img/logo-mark.svg" width="34" height="34" alt=""> <span class="brand-text"><b>پنل مدیریت تپلیفای</b></span></div>
    <?php if ($error): ?><div class="admin-alert"><i class="fa-solid fa-triangle-exclamation"></i> <?= h($error) ?></div><?php endif; ?>
    <?php if ($success): ?><div class="admin-alert admin-alert-ok"><i class="fa-solid fa-circle-check"></i> <?= h($success) ?></div><?php endif; ?>
    <?php if ($hasInitialPw): ?><div class="admin-alert admin-alert-ok"><i class="fa-solid fa-key"></i> نصب جدید: رمز اولیه‌ی ادمین در فایل <code dir="ltr">data/INITIAL_ADMIN_PASSWORD.txt</code> روی سرور ذخیره شده است.</div><?php endif; ?>
    <label>نام کاربری
      <input type="text" name="username" required autofocus autocomplete="username">
    </label>
    <label>رمز عبور
      <input type="password" name="password" required autocomplete="current-password">
    </label>
    <button type="submit" class="btn-pill btn-accent-pill w-100"><i class="fa-solid fa-right-to-bracket"></i> ورود</button>
    <a href="../index.php" class="admin-back"><i class="fa-solid fa-arrow-right"></i> بازگشت به سایت</a>
  </form>
</body>
</html>
