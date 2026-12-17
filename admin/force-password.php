<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

if (!is_admin()) { header('Location: login.php'); exit; }
if (!must_change_password()) { header('Location: index.php'); exit; }

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $sentCsrf = $_POST['csrf'] ?? '';
    if (!csrf_valid(is_string($sentCsrf) ? $sentCsrf : null)) {
        $error = 'نشست شما منقضی شده. صفحه را تازه‌سازی کن و دوباره تلاش کن.';
    } else {
        $current = $_POST['current'] ?? '';
        $new = $_POST['new'] ?? '';
        $new2 = $_POST['new2'] ?? '';

        if ($new !== $new2) {
            $error = 'رمز جدید و تکرار آن یکسان نیستند.';
        } elseif ($err = set_admin_password((int)$_SESSION['admin_id'], $current, $new)) {
            $error = $err . '.';
        } else {
            header('Location: index.php');
            exit;
        }
    }
}

$csrf = csrf_token();
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>تغییر رمز عبور — <?= h(APP_NAME) ?></title>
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
    <div class="brand mb-3"><img class="brand-mark" src="../assets/img/logo-mark.svg" width="34" height="34" alt=""> <span class="brand-text"><b>تغییر رمز عبور پیش‌فرض</b></span></div>
    <p class="view-sub" style="margin-bottom:8px">
      این حساب هنوز با رمز اولیه‌ی نصب فعال است. برای امنیت سایت، پیش از ادامه باید یک رمز عبور جدید تعیین کنی.
    </p>
    <?php if ($error): ?><div class="admin-alert"><i class="fa-solid fa-triangle-exclamation"></i> <?= h($error) ?></div><?php endif; ?>
    <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
    <label>رمز فعلی (از فایل data/INITIAL_ADMIN_PASSWORD.txt)
      <input type="password" name="current" required autocomplete="current-password" autofocus>
    </label>
    <label>رمز جدید (حداقل ۱۰ کاراکتر)
      <input type="password" name="new" required autocomplete="new-password" minlength="10">
    </label>
    <label>تکرار رمز جدید
      <input type="password" name="new2" required autocomplete="new-password" minlength="10">
    </label>
    <button type="submit" class="btn-pill btn-accent-pill w-100"><i class="fa-solid fa-check"></i> ذخیره و ورود به پنل</button>
  </form>
</body>
</html>
