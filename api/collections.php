<?php
require_once __DIR__ . '/../config.php';

header('Cache-Control: no-cache');
$id = (int)($_GET['id'] ?? 0);

if (!$id) json_response(['collections' => collections_overview(true)]);

$c = find_collection($id, true);
if (!$c) json_response(['error' => 'not found'], 404);
$liked = liked_ids(current_user());
$tracks = array_map(fn($t) => track_payload($t, $liked), collection_track_rows($id));
$overview = array_values(array_filter(collections_overview(true), fn($x) => $x['id'] === $id));
json_response(['collection' => $overview[0] ?? ['id' => $id, 'name' => $c['name'], 'description' => $c['description'], 'track_count' => count($tracks), 'covers' => [], 'share_url' => collection_url($id)], 'tracks' => $tracks]);
