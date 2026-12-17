<?php
require_once __DIR__ . '/../config.php';

$t = find_track((int)($_GET['id'] ?? 0));
if (!$t) json_response(['error' => 'not found'], 404);

header('Cache-Control: public, max-age=60');
json_response(['lyrics' => (string)($t['lyrics'] ?? ''), 'album' => (string)$t['album']]);
