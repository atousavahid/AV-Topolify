<?php
if (is_file(__DIR__ . '/config.local.php')) require_once __DIR__ . '/config.local.php';

defined('APP_NAME') || define('APP_NAME', 'Topolify');
defined('APP_LOCALE') || define('APP_LOCALE', 'fa');

defined('APP_URL') || define('APP_URL', 'https://topolify.ir');

defined('TRUSTED_PROXY_HEADER') || define('TRUSTED_PROXY_HEADER', '');

defined('INDEX_TRACK_PAGES') || define('INDEX_TRACK_PAGES', true);

defined('STREAM_ACCEL') || define('STREAM_ACCEL', '');
defined('STREAM_ACCEL_PREFIX') || define('STREAM_ACCEL_PREFIX', '/_music/');

ini_set('display_errors', '0');
ini_set('log_errors', '1');
if (!is_dir(__DIR__ . '/data')) @mkdir(__DIR__ . '/data', 0775, true);
ini_set('error_log', __DIR__ . '/data/php-error.log');
error_reporting(E_ALL);

$GLOBALS['__is_api_request'] = static function (): bool {
    $script = $_SERVER['SCRIPT_NAME'] ?? '';
    return str_contains($script, '/api/') || str_contains($script, 'actions.php');
};

set_exception_handler(function (Throwable $e) {
    error_log('Uncaught ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        if ($GLOBALS['__is_api_request']()) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['error' => 'خطای داخلی سرور. لطفاً بعداً دوباره تلاش کن.'], JSON_UNESCAPED_UNICODE);
        } else {
            header('Content-Type: text/html; charset=utf-8');
            echo '<!doctype html><meta charset="utf-8"><title>خطا</title><p style="font-family:sans-serif;padding:2rem">خطای داخلی سرور. لطفاً بعداً دوباره تلاش کن.</p>';
        }
    }
});

define('MAX_UPLOAD_BYTES', 60 * 1024 * 1024);
define('MAX_ART_BYTES', 8 * 1024 * 1024);
define('LOGIN_MAX_ATTEMPTS', 5);
define('LOGIN_USER_MAX_ATTEMPTS', 25);
define('LOGIN_LOCKOUT_SECONDS', 5 * 60);
define('ADMIN_IDLE_SECONDS', 2 * 60 * 60);
define('MIN_PASSWORD_LENGTH', 10);
define('MAX_GUEST_PLAYLISTS', 50);
define('SCAN_INTERVAL_SECONDS', 20);

require_once __DIR__ . '/includes/db.php';
require_once __DIR__ . '/includes/functions.php';
