<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

header('Cache-Control: no-store');
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($method === 'POST' ? null : 'list');

function owned_playlist(PDO $pdo, ?array $user, int $id): array {
    if ($user && $id) {
        $stmt = $pdo->prepare("SELECT * FROM playlists WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $user['id']]);
        if ($row = $stmt->fetch()) return $row;
    }
    json_response(['error' => 'not found'], 404);
}

if ($method === 'GET') {
    $user = current_user();

    if ($action === 'list') {
        if (!$user) json_response(['playlists' => []]);
        $stmt = $pdo->prepare("SELECT p.*, (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
                               FROM playlists p WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC");
        $stmt->execute([$user['id']]);
        json_response(['playlists' => $stmt->fetchAll()]);
    }

    if ($action === 'tracks') {
        $playlist = owned_playlist($pdo, $user, (int)($_GET['id'] ?? 0));
        $stmt = $pdo->prepare("SELECT t.* FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id
                               WHERE pt.playlist_id = ? ORDER BY pt.position ASC, pt.id ASC");
        $stmt->execute([$playlist['id']]);
        $liked = liked_ids($user);
        json_response(['playlist' => $playlist, 'tracks' => array_map(fn($t) => track_payload($t, $liked), $stmt->fetchAll())]);
    }
    json_response(['error' => 'bad request'], 400);
}

if ($method === 'POST') {
    verify_csrf();
    $body = read_json_body();
    $action = $action ?? ($body['action'] ?? 'create');

    if ($action === 'create') {
        $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 60);
        if ($name === '') json_response(['error' => 'name required'], 400);
        $user = current_user(true);
        $count = $pdo->prepare("SELECT COUNT(*) FROM playlists WHERE user_id = ?");
        $count->execute([$user['id']]);
        if ((int)$count->fetchColumn() >= MAX_GUEST_PLAYLISTS) json_response(['error' => 'به حداکثر تعداد پلی‌لیست رسیده‌ای'], 400);
        $pdo->prepare("INSERT INTO playlists (user_id, name) VALUES (?, ?)")->execute([$user['id'], $name]);
        json_response(['id' => (int)$pdo->lastInsertId(), 'name' => $name]);
    }

    $user = current_user();
    $playlist = owned_playlist($pdo, $user, (int)($body['playlist_id'] ?? 0));

    if ($action === 'add') {
        $trackId = (int)($body['track_id'] ?? 0);
        if (!find_track($trackId)) json_response(['error' => 'آهنگ پیدا نشد'], 404);
        $pos = $pdo->prepare("SELECT COALESCE(MAX(position), 0) + 1 FROM playlist_tracks WHERE playlist_id = ?");
        $pos->execute([$playlist['id']]);
        $pdo->prepare("INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?)")
            ->execute([$playlist['id'], $trackId, (int)$pos->fetchColumn()]);
        json_response(['ok' => true]);
    }
    if ($action === 'remove') {
        $pdo->prepare("DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?")
            ->execute([$playlist['id'], (int)($body['track_id'] ?? 0)]);
        json_response(['ok' => true]);
    }
    if ($action === 'rename') {
        $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 60);
        if ($name === '') json_response(['error' => 'name required'], 400);
        $pdo->prepare("UPDATE playlists SET name = ? WHERE id = ?")->execute([$name, $playlist['id']]);
        json_response(['ok' => true, 'name' => $name]);
    }
    if ($action === 'delete') {
        $pdo->prepare("DELETE FROM playlists WHERE id = ?")->execute([$playlist['id']]);
        json_response(['ok' => true]);
    }
}

json_response(['error' => 'bad request'], 400);
