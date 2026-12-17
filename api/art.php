<?php
require_once __DIR__ . '/../config.php';

$id = (int)($_GET['id'] ?? 0);
$row = find_track($id);

$fallback = function () {
    header('Location: ../assets/img/default-art.svg');
    exit;
};
if (!$row || !$row['has_art']) $fallback();

$artPath = art_file_path($row['filename']);
if (!is_file($artPath)) $fallback();

$mtime = (int)filemtime($artPath);
$etag  = '"' . dechex($mtime) . '-' . dechex((int)filesize($artPath)) . '"';
header('Content-Type: image/jpeg');
header('X-Content-Type-Options: nosniff');
header('ETag: ' . $etag);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
header('Cache-Control: ' . (isset($_GET['v']) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600, must-revalidate'));

if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
header('Content-Length: ' . filesize($artPath));
readfile($artPath);
