<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

header('Cache-Control: no-store');
$method = $_SERVER['REQUEST_METHOD'];
$pdo = db();

if ($method === 'GET') {
    $user = current_user();
    if (!$user) json_response(['tracks' => []]);
    $stmt = $pdo->prepare("SELECT t.* FROM tracks t JOIN likes l ON l.track_id = t.id
                           WHERE l.user_id = ? ORDER BY l.created_at DESC, l.id DESC");
    $stmt->execute([$user['id']]);
    $all = array_flip(array_map(fn($t) => (int)$t['id'], $stmt->fetchAll()));
    $stmt->execute([$user['id']]);
    json_response(['tracks' => array_map(fn($t) => track_payload($t, $all), $stmt->fetchAll())]);
}

if ($method === 'POST') {
    verify_csrf();
    $trackId = (int)(read_json_body()['track_id'] ?? 0);
    if (!$trackId) json_response(['error' => 'track_id required'], 400);
    if (!find_track($trackId)) json_response(['error' => 'آهنگ پیدا نشد'], 404);

    $user = current_user(true);
    if (!$user) json_response(['error' => 'خطا در ایجاد حساب مهمان'], 500);

    $del = $pdo->prepare("DELETE FROM likes WHERE user_id = ? AND track_id = ?");
    $del->execute([$user['id'], $trackId]);
    if ($del->rowCount() > 0) json_response(['liked' => false]);
    $pdo->prepare("INSERT OR IGNORE INTO likes (user_id, track_id) VALUES (?, ?)")->execute([$user['id'], $trackId]);
    json_response(['liked' => true]);
}

json_response(['error' => 'method not allowed'], 405);
