<?php
require_once __DIR__ . '/../config.php';

header('Cache-Control: no-store');
scan_music_folder();
$user = current_user();
$pdo = db();

$q = trim((string)($_GET['q'] ?? ''));
$limit = max(1, min(1000, (int)($_GET['limit'] ?? 500)));
$offset = max(0, (int)($_GET['offset'] ?? 0));

if ($q !== '') {
    $like = '%' . addcslashes(mb_substr($q, 0, 100), '%_\\') . '%';
    $stmt = $pdo->prepare("SELECT * FROM tracks
                           WHERE title LIKE :q ESCAPE '\\' OR artist LIKE :q ESCAPE '\\' OR album LIKE :q ESCAPE '\\'
                           ORDER BY artist, title LIMIT :l OFFSET :o");
    $stmt->bindValue(':q', $like);
} else {
    $stmt = $pdo->prepare("SELECT * FROM tracks ORDER BY created_at DESC, id DESC LIMIT :l OFFSET :o");
}
$stmt->bindValue(':l', $limit, PDO::PARAM_INT);
$stmt->bindValue(':o', $offset, PDO::PARAM_INT);
$stmt->execute();

$liked = liked_ids($user);
json_response([
    'tracks' => array_map(fn($t) => track_payload($t, $liked), $stmt->fetchAll()),
    'limit'  => $limit,
    'offset' => $offset,
]);
