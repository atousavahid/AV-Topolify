<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'method not allowed'], 405);
verify_csrf();

$id = (int)(read_json_body()['id'] ?? 0);
if (!$id || !find_track($id)) json_response(['error' => 'not found'], 404);

if (rate_limit_allow('share:' . client_ip(), 60, 3600)) {
    db()->prepare("UPDATE tracks SET shares = shares + 1 WHERE id = ?")->execute([$id]);
}
json_response(['ok' => true]);
