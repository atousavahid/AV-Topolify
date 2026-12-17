<?php
function ensure_session(): void {
    if (session_status() !== PHP_SESSION_NONE) return;
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('topolify_sid');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}
session_name('topolify_sid');
if (!empty($_COOKIE['topolify_sid'])) ensure_session();

if (str_contains($_SERVER['SCRIPT_NAME'] ?? '', '/admin/') && !headers_sent()) {
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: no-store');
}

function login_identifier(string $username): string {
    return client_ip() . '|' . mb_strtolower(trim($username));
}

function login_is_locked(string $identifier): int {
    $pdo = db();
    $since = time() - LOGIN_LOCKOUT_SECONDS;

    $stmt = $pdo->prepare("SELECT COUNT(*), MAX(created_at) FROM login_attempts WHERE identifier = ? AND created_at > ?");
    $stmt->execute([$identifier, $since]);
    [$count, $last] = $stmt->fetch(PDO::FETCH_NUM);
    $remaining = 0;
    if ((int)$count >= LOGIN_MAX_ATTEMPTS) $remaining = LOGIN_LOCKOUT_SECONDS - (time() - (int)$last);

    $user = substr($identifier, (int)strpos($identifier, '|') + 1);
    $stmt = $pdo->prepare("SELECT COUNT(*), MAX(created_at) FROM login_attempts WHERE identifier LIKE ? ESCAPE '\\' AND created_at > ?");
    $stmt->execute(['%|' . addcslashes($user, '%_\\'), $since]);
    [$ucount, $ulast] = $stmt->fetch(PDO::FETCH_NUM);
    if ((int)$ucount >= LOGIN_USER_MAX_ATTEMPTS) $remaining = max($remaining, LOGIN_LOCKOUT_SECONDS - (time() - (int)$ulast));

    return max(0, $remaining);
}

function login_record_failure(string $identifier): void {
    db()->prepare("INSERT INTO login_attempts (identifier, created_at) VALUES (?, ?)")->execute([$identifier, time()]);
}

function login_clear_failures(string $identifier): void {
    db()->prepare("DELETE FROM login_attempts WHERE identifier = ?")->execute([$identifier]);
}

function admin_login(string $username, string $password): bool {
    ensure_session();
    $pdo = db();
    $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ? AND is_admin = 1");
    $stmt->execute([$username]);
    $user = $stmt->fetch();
    $hash = $user['password_hash'] ?? '$2y$10$usesomesillystringforsaltuuK7r5gO4S0ZQK3jJt6H8z0xqY5m1u';
    $ok = password_verify($password, $hash);
    if ($user && $ok) {
        session_regenerate_id(true);
        $_SESSION['admin_id'] = $user['id'];
        $_SESSION['admin_username'] = $user['username'];
        $_SESSION['must_change_password'] = (bool)$user['must_change_password'];
        $_SESSION['last_seen'] = time();
        return true;
    }
    return false;
}

function is_admin(): bool {
    if (empty($_SESSION['admin_id'])) return false;
    if (time() - (int)($_SESSION['last_seen'] ?? 0) > ADMIN_IDLE_SECONDS) {
        admin_logout();
        return false;
    }
    $_SESSION['last_seen'] = time();
    return true;
}

function must_change_password(): bool {
    return is_admin() && !empty($_SESSION['must_change_password']);
}

function require_admin(): void {
    if (!is_admin()) {
        header('Location: login.php');
        exit;
    }
    if (must_change_password() && basename($_SERVER['SCRIPT_NAME']) !== 'force-password.php') {
        header('Location: force-password.php');
        exit;
    }
}

function admin_logout(): void {
    if (session_status() !== PHP_SESSION_ACTIVE) return;
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

function set_admin_password(int $adminId, string $current, string $new): ?string {
    $stmt = db()->prepare("SELECT * FROM users WHERE id = ? AND is_admin = 1");
    $stmt->execute([$adminId]);
    $admin = $stmt->fetch();
    if (!$admin || !password_verify($current, $admin['password_hash'])) return 'رمز عبور فعلی اشتباه است';
    if (mb_strlen($new) < MIN_PASSWORD_LENGTH) return 'رمز جدید باید حداقل ' . MIN_PASSWORD_LENGTH . ' کاراکتر باشد';
    if ($new === $current) return 'رمز جدید نباید با رمز فعلی یکسان باشد';
    db()->prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?")
        ->execute([password_hash($new, PASSWORD_DEFAULT), $adminId]);
    $_SESSION['must_change_password'] = false;
    session_regenerate_id(true);
    clear_initial_password_file();
    return null;
}

function csrf_token(): string {
    ensure_session();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_valid(?string $sent): bool {
    $expected = $_SESSION['csrf_token'] ?? null;
    return $expected && $sent && hash_equals($expected, $sent);
}

function verify_csrf(): void {
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? (read_json_body()['csrf'] ?? null));
    if (!csrf_valid(is_string($sent) ? $sent : null)) {
        json_response(['error' => 'درخواست نامعتبر است (csrf). صفحه را تازه‌سازی کنید.'], 419);
    }
}
