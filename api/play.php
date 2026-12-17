<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'method not allowed'], 405);
verify_csrf();

$id = (int)(read_json_body()['id'] ?? 0);
if (!$id) json_response(['error' => 'id required'], 400);

if (find_track($id) && rate_limit_allow('play:' . client_ip() . ':' . $id, 3, 60)) register_play($id);

json_response(['ok' => true]);
