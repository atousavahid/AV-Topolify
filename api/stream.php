<?php
require_once __DIR__ . '/../config.php';

$id = (int)($_GET['id'] ?? 0);
$row = find_track($id);
if (!$row) { http_response_code(404); exit('Not found'); }

$path = MUSIC_DIR . '/' . $row['filename'];
if (!is_file($path)) { http_response_code(404); exit('File missing'); }

$size  = (int)filesize($path);
$mtime = (int)filemtime($path);
$ext   = strtolower(pathinfo($path, PATHINFO_EXTENSION));
$mimes = ['mp3' => 'audio/mpeg', 'ogg' => 'audio/ogg', 'wav' => 'audio/wav', 'm4a' => 'audio/mp4', 'flac' => 'audio/flac'];
$mime  = $mimes[$ext] ?? 'application/octet-stream';
$etag  = '"' . dechex($mtime) . '-' . dechex($size) . '"';

header('Content-Type: ' . $mime);
header('Accept-Ranges: bytes');
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: inline; filename="track-' . $id . '.' . $ext . '"');
header('ETag: ' . $etag);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
header('Cache-Control: public, max-age=86400');

$hasRange = !empty($_SERVER['HTTP_RANGE']);
if (!$hasRange && (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag)) {
    http_response_code(304);
    exit;
}

$start = 0;
$end = $size - 1;
$status = 200;

if ($hasRange && $size > 0) {
    if (!preg_match('/^bytes=(\d*)-(\d*)$/', trim($_SERVER['HTTP_RANGE']), $m) || ($m[1] === '' && $m[2] === '')) {
    } else {
        if ($m[1] === '') {
            $start = max(0, $size - (int)$m[2]);
        } else {
            $start = (int)$m[1];
            if ($m[2] !== '') $end = min((int)$m[2], $size - 1);
        }
        if ($start >= $size || $start > $end) {
            http_response_code(416);
            header('Content-Range: bytes */' . $size);
            exit;
        }
        $status = 206;
    }
}
$length = $end - $start + 1;

if (STREAM_ACCEL === 'x-sendfile' && $status === 200) {
    header('X-Sendfile: ' . $path);
    exit;
}
if (STREAM_ACCEL === 'x-accel') {
    header('X-Accel-Redirect: ' . STREAM_ACCEL_PREFIX . rawurlencode($row['filename']));
    exit;
}

http_response_code($status);
if ($status === 206) header("Content-Range: bytes $start-$end/$size");
header('Content-Length: ' . $length);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;

@set_time_limit(0);
while (ob_get_level() > 0) ob_end_clean();

$fh = fopen($path, 'rb');
fseek($fh, $start);
$left = $length;
while ($left > 0 && !feof($fh) && !connection_aborted()) {
    $chunk = fread($fh, min(65536, $left));
    if ($chunk === false || $chunk === '') break;
    echo $chunk;
    $left -= strlen($chunk);
    flush();
}
fclose($fh);
