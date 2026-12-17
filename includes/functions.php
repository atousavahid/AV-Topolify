<?php
require_once __DIR__ . '/id3reader.php';

const ALLOWED_EXT = ['mp3', 'ogg', 'wav', 'm4a', 'flac'];


function is_https(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') return true;
    if (($_SERVER['SERVER_PORT'] ?? '') === '443') return true;
    return strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

function client_ip(): string {
    if (TRUSTED_PROXY_HEADER !== '' && !empty($_SERVER[TRUSTED_PROXY_HEADER])) {
        $candidate = trim(explode(',', (string)$_SERVER[TRUSTED_PROXY_HEADER])[0]);
        if (filter_var($candidate, FILTER_VALIDATE_IP)) return $candidate;
    }
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

function app_base_path(): string {
    static $path = null;
    if ($path !== null) return $path;
    $path = '';
    $doc = isset($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;
    $root = realpath(__DIR__ . '/..');
    if ($doc && $root) {
        $doc = str_replace('\\', '/', $doc);
        $root = str_replace('\\', '/', $root);
        if (strpos($root, $doc) === 0) $path = rtrim(substr($root, strlen($doc)), '/');
    }
    return $path;
}

function base_url(): string {
    if (APP_URL !== '') return rtrim(APP_URL, '/');
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if (!preg_match('/^[a-z0-9.\-]+(:\d{1,5})?$/i', $host)) $host = $_SERVER['SERVER_NAME'] ?? 'localhost';
    return (is_https() ? 'https' : 'http') . '://' . $host . app_base_path();
}

function abs_url(string $path = ''): string {
    return base_url() . '/' . ltrim($path, '/');
}

function asset(string $path): string {
    $file = __DIR__ . '/../' . $path;
    $v = is_file($file) ? filemtime($file) : 0;
    return $path . '?v=' . $v;
}

function h($s): string {
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function json_response($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function read_json_body(): array {
    static $body = null;
    if ($body === null) {
        $raw = file_get_contents('php://input');
        $decoded = $raw !== '' && $raw !== false ? json_decode($raw, true) : null;
        $body = is_array($decoded) ? $decoded : [];
    }
    return $body;
}


function scan_music_folder(bool $force = false): void {
    $marker = DATA_DIR . '/.last-scan';
    if (!$force && is_file($marker) && (time() - (int)@filemtime($marker)) < SCAN_INTERVAL_SECONDS) return;
    @touch($marker);

    $pdo = db();
    $files = [];
    foreach (new DirectoryIterator(MUSIC_DIR) as $f) {
        if ($f->isDot() || $f->isDir()) continue;
        $ext = strtolower($f->getExtension());
        if (!in_array($ext, ALLOWED_EXT, true)) continue;
        $files[$f->getFilename()] = $f->getMTime();
    }

    $existing = $pdo->query("SELECT filename, mtime FROM tracks")->fetchAll(PDO::FETCH_KEY_PAIR);

    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $del = $pdo->prepare("DELETE FROM tracks WHERE filename = ?");
        foreach (array_keys(array_diff_key($existing, $files)) as $fn) {
            $del->execute([$fn]);
            $art = art_file_path((string)$fn);
            if (is_file($art)) @unlink($art);
        }

        $ins = $pdo->prepare("INSERT INTO tracks (filename, title, artist, album, duration, filesize, has_art, mtime, art_v)
                              VALUES (:filename, :title, :artist, :album, :duration, :filesize, :has_art, :mtime, :art_v)
                              ON CONFLICT(filename) DO UPDATE SET
                                  title=excluded.title, artist=excluded.artist, album=excluded.album,
                                  duration=excluded.duration, filesize=excluded.filesize,
                                  has_art=excluded.has_art, mtime=excluded.mtime, art_v=excluded.art_v");

        foreach ($files as $filename => $mtime) {
            if (isset($existing[$filename]) && (int)$existing[$filename] === (int)$mtime) continue;
            $path = MUSIC_DIR . '/' . $filename;
            $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));

            if ($ext === 'mp3') {
                $meta = read_track_metadata($path);
            } else {
                $meta = basic_metadata($path, $filename);
                $meta['duration'] = read_other_duration($path, $ext);
            }

            $artPath = art_file_path($filename);
            $hasArt = is_file($artPath) ? 1 : 0;
            if (!empty($meta['art']['data']) && store_art_bytes($meta['art']['data'], $artPath)) $hasArt = 1;

            $ins->execute([
                ':filename' => $filename,
                ':title'    => $meta['title'] ?: pathinfo($filename, PATHINFO_FILENAME),
                ':artist'   => $meta['artist'] ?: 'Unknown Artist',
                ':album'    => $meta['album'] ?? '',
                ':duration' => (int)($meta['duration'] ?? 0),
                ':filesize' => (int)filesize($path),
                ':has_art'  => $hasArt,
                ':mtime'    => $mtime,
                ':art_v'    => time(),
            ]);
        }
        $pdo->exec('COMMIT');
    } catch (Throwable $e) {
        $pdo->exec('ROLLBACK');
        throw $e;
    }
}

function basic_metadata(string $path, string $filename): array {
    $title = pathinfo($filename, PATHINFO_FILENAME);
    $artist = 'Unknown Artist';
    if (strpos($title, ' - ') !== false) {
        [$a, $t] = array_map('trim', explode(' - ', $title, 2));
        if ($a && $t) { $artist = $a; $title = $t; }
    }
    return ['title' => $title, 'artist' => $artist, 'album' => '', 'duration' => 0, 'art' => null];
}


function art_file_path(string $filename): string {
    return DATA_DIR . '/art/' . md5($filename) . '.jpg';
}

function store_art_bytes(string $data, string $dest): bool {
    if (strlen($data) > 12 * 1024 * 1024) return false;
    if (!is_dir(dirname($dest))) @mkdir(dirname($dest), 0775, true);
    if (!function_exists('imagecreatefromstring')) return (bool)file_put_contents($dest, $data);
    $src = @imagecreatefromstring($data);
    if (!$src) return false;
    $src = resize_gd($src, 800);
    $ok = imagejpeg($src, $dest, 88);
    imagedestroy($src);
    return $ok;
}

function resize_gd($src, int $max) {
    $w = imagesx($src); $h = imagesy($src);
    if ($w <= $max && $h <= $max) return $src;
    $ratio = min($max / $w, $max / $h);
    $nw = max(1, (int)round($w * $ratio)); $nh = max(1, (int)round($h * $ratio));
    $dst = imagecreatetruecolor($nw, $nh);
    imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($src);
    return $dst;
}

function validate_art_upload(string $tmpPath, int $size): ?string {
    if ($size <= 0) return 'فایل خالی است';
    if ($size > MAX_ART_BYTES) return 'حجم تصویر بیشتر از حد مجاز است (حداکثر ' . human_filesize(MAX_ART_BYTES) . ')';
    $info = @getimagesize($tmpPath);
    if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true)) {
        return 'فقط تصویر JPG، PNG یا WEBP مجاز است';
    }
    return null;
}

function save_custom_art(int $id, string $tmpPath, string $mime): bool {
    $stmt = db()->prepare("SELECT filename FROM tracks WHERE id = ?");
    $stmt->execute([$id]);
    $filename = $stmt->fetchColumn();
    if (!$filename) return false;

    $src = match ($mime) {
        'image/jpeg' => @imagecreatefromjpeg($tmpPath),
        'image/png'  => @imagecreatefrompng($tmpPath),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($tmpPath) : false,
        default      => false,
    };
    if (!$src) return false;
    $src = resize_gd($src, 800);
    if (!is_dir(DATA_DIR . '/art')) mkdir(DATA_DIR . '/art', 0775, true);
    $ok = imagejpeg($src, art_file_path((string)$filename), 88);
    imagedestroy($src);
    if ($ok) {
        db()->prepare("UPDATE tracks SET has_art = 1, art_v = ? WHERE id = ?")->execute([time(), $id]);
        foreach (glob(DATA_DIR . '/share/' . $id . '-*.png') ?: [] as $f) @unlink($f);
    }
    return $ok;
}


function format_duration(int $seconds): string {
    if ($seconds <= 0) return '--:--';
    return sprintf('%d:%02d', intdiv($seconds, 60), $seconds % 60);
}

function human_filesize(int $bytes): string {
    $units = ['B', 'KB', 'MB', 'GB'];
    $i = 0; $val = $bytes;
    while ($val >= 1024 && $i < count($units) - 1) { $val /= 1024; $i++; }
    return round($val, 1) . ' ' . $units[$i];
}

function iso8601_duration(int $seconds): string {
    return sprintf('PT%dM%dS', intdiv($seconds, 60), $seconds % 60);
}

function track_page_url(int $id): string { return abs_url('index.php?t=' . $id); }
function track_art_path(array $t): ?string {
    return !empty($t['has_art']) ? 'api/art.php?id=' . (int)$t['id'] . '&v=' . (int)($t['art_v'] ?? 0) : null;
}

function track_payload(array $t, array $likedIds = []): array {
    $id = (int)$t['id'];
    return [
        'id'           => $id,
        'title'        => $t['title'],
        'artist'       => $t['artist'],
        'album'        => $t['album'] ?? '',
        'duration'     => (int)$t['duration'],
        'duration_fmt' => format_duration((int)$t['duration']),
        'src'          => 'api/stream.php?id=' . $id,
        'art'          => track_art_path($t),
        'share_url'    => track_page_url($id),
        'plays'        => (int)($t['plays'] ?? 0),
        'has_lyrics'   => ($t['lyrics'] ?? '') !== '',
        'liked'        => isset($likedIds[$id]),
    ];
}

function liked_ids(?array $user): array {
    if (!$user) return [];
    $stmt = db()->prepare("SELECT track_id FROM likes WHERE user_id = ?");
    $stmt->execute([$user['id']]);
    return array_flip(array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
}

function find_track(int $id): ?array {
    $stmt = db()->prepare("SELECT * FROM tracks WHERE id = ?");
    $stmt->execute([$id]);
    return $stmt->fetch() ?: null;
}


function validate_audio_upload(string $tmpPath, string $ext, int $size): ?string {
    if ($size <= 0) return 'فایل خالی است';
    if ($size > MAX_UPLOAD_BYTES) return 'حجم فایل بیشتر از حد مجاز است (حداکثر ' . human_filesize(MAX_UPLOAD_BYTES) . ')';
    $allowedMimes = [
        'mp3'  => ['audio/mpeg', 'audio/mp3', 'application/octet-stream'],
        'ogg'  => ['audio/ogg', 'application/ogg', 'audio/opus', 'video/ogg'],
        'wav'  => ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
        'm4a'  => ['audio/mp4', 'audio/x-m4a', 'audio/aac', 'video/mp4', 'audio/m4a'],
        'flac' => ['audio/flac', 'audio/x-flac'],
    ];
    if (!isset($allowedMimes[$ext])) return 'پسوند فایل پشتیبانی نمی‌شود';
    $finfo = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : false;
    $mime = $finfo ? finfo_file($finfo, $tmpPath) : '';
    if ($finfo) finfo_close($finfo);
    if (!$mime) return 'نوع فایل قابل تشخیص نیست';
    if (!in_array($mime, $allowedMimes[$ext], true)) return 'نوع فایل با پسوند آن مطابقت ندارد';
    return null;
}

function safe_filename(string $name): string {
    $name = preg_replace('/[^\p{L}\p{N}\p{M}_.\- ()\[\]]+/u', '', $name) ?? '';
    $name = trim(preg_replace('/\.{2,}/', '.', $name), " .-");
    if (mb_strlen($name) > 120) $name = mb_substr($name, 0, 120);
    return $name !== '' ? $name : ('track_' . time());
}

function update_track_meta(int $id, string $title, string $artist, string $album, ?string $lyrics = null): bool {
    $title = mb_substr(trim($title), 0, 200);
    $artist = mb_substr(trim($artist), 0, 200);
    $album = mb_substr(trim($album), 0, 200);
    if ($title === '') return false;
    if ($lyrics !== null) {
        $lyrics = mb_substr(str_replace("\r\n", "\n", $lyrics), 0, 30000);
        $stmt = db()->prepare("UPDATE tracks SET title = ?, artist = ?, album = ?, lyrics = ? WHERE id = ?");
        return $stmt->execute([$title, $artist ?: 'Unknown Artist', $album, $lyrics, $id]);
    }
    $stmt = db()->prepare("UPDATE tracks SET title = ?, artist = ?, album = ? WHERE id = ?");
    return $stmt->execute([$title, $artist ?: 'Unknown Artist', $album, $id]);
}

function register_play(int $id): void {
    db()->prepare("UPDATE tracks SET plays = plays + 1 WHERE id = ?")->execute([$id]);
}



function collection_url(int $id): string { return abs_url('index.php?c=' . $id); }

function find_collection(int $id, bool $publishedOnly = true): ?array {
    $stmt = db()->prepare("SELECT * FROM collections WHERE id = ?" . ($publishedOnly ? " AND is_published = 1" : ""));
    $stmt->execute([$id]);
    return $stmt->fetch() ?: null;
}

function collection_track_rows(int $id): array {
    $stmt = db()->prepare("SELECT t.* FROM collection_tracks ct JOIN tracks t ON t.id = ct.track_id
                           WHERE ct.collection_id = ? ORDER BY ct.position ASC, ct.id ASC");
    $stmt->execute([$id]);
    return $stmt->fetchAll();
}

function collections_overview(bool $publishedOnly = true): array {
    $rows = db()->query("SELECT * FROM collections " . ($publishedOnly ? "WHERE is_published = 1 " : "") . "ORDER BY position ASC, id ASC")->fetchAll();
    $out = [];
    foreach ($rows as $c) {
        $tracks = collection_track_rows((int)$c['id']);
        if ($publishedOnly && !$tracks) continue;
        $covers = [];
        foreach ($tracks as $t) { if ($p = track_art_path($t)) $covers[] = $p; if (count($covers) >= 4) break; }
        $out[] = [
            'id' => (int)$c['id'], 'name' => $c['name'], 'description' => $c['description'],
            'is_published' => (int)$c['is_published'], 'track_count' => count($tracks),
            'duration' => array_sum(array_map(fn($t) => (int)$t['duration'], $tracks)),
            'covers' => $covers, 'first_track_id' => $tracks ? (int)$tracks[0]['id'] : null,
            'share_url' => collection_url((int)$c['id']),
        ];
    }
    return $out;
}

function collection_set_tracks(int $id, array $trackIds): void {
    $pdo = db();
    $valid = [];
    $check = $pdo->prepare("SELECT 1 FROM tracks WHERE id = ?");
    foreach ($trackIds as $tid) {
        $tid = (int)$tid;
        if ($tid > 0 && !isset($valid[$tid])) { $check->execute([$tid]); if ($check->fetchColumn()) $valid[$tid] = true; }
    }
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $pdo->prepare("DELETE FROM collection_tracks WHERE collection_id = ?")->execute([$id]);
        $ins = $pdo->prepare("INSERT INTO collection_tracks (collection_id, track_id, position) VALUES (?, ?, ?)");
        $pos = 0;
        foreach (array_keys($valid) as $tid) $ins->execute([$id, $tid, $pos++]);
        $pdo->exec('COMMIT');
    } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
}
