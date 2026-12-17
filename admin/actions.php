<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';

if (!is_admin()) json_response(['error' => 'ورود لازم است'], 401);

$action = $_GET['action'] ?? $_POST['action'] ?? '';
$pdo = db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') verify_csrf();

if (must_change_password() && $action !== 'change_password') {
    json_response(['error' => 'ابتدا باید رمز عبور را تغییر دهید'], 403);
}

if ($action === 'upload' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (empty($_FILES['files'])) json_response(['error' => 'فایلی انتخاب نشده'], 400);

    $results = [];
    $files = $_FILES['files'];
    $count = is_array($files['name']) ? count($files['name']) : 0;

    for ($i = 0; $i < $count; $i++) {
        if ($files['error'][$i] !== UPLOAD_ERR_OK) {
            $results[] = ['name' => $files['name'][$i], 'ok' => false, 'reason' => 'خطا در آپلود'];
            continue;
        }
        $origName = $files['name'][$i];
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, ALLOWED_EXT, true)) {
            $results[] = ['name' => $origName, 'ok' => false, 'reason' => 'نوع فایل پشتیبانی نمی‌شود'];
            continue;
        }
        $err = validate_audio_upload($files['tmp_name'][$i], $ext, (int)$files['size'][$i]);
        if ($err) {
            $results[] = ['name' => $origName, 'ok' => false, 'reason' => $err];
            continue;
        }
        $safeName = safe_filename(pathinfo($origName, PATHINFO_FILENAME)) . '.' . $ext;
        $dest = MUSIC_DIR . '/' . $safeName;
        $n = 1;
        while (is_file($dest)) {
            $safeName = safe_filename(pathinfo($origName, PATHINFO_FILENAME)) . '-' . $n . '.' . $ext;
            $dest = MUSIC_DIR . '/' . $safeName;
            $n++;
        }
        if (move_uploaded_file($files['tmp_name'][$i], $dest)) {
            $results[] = ['name' => $origName, 'ok' => true];
        } else {
            $results[] = ['name' => $origName, 'ok' => false, 'reason' => 'ذخیره فایل ممکن نشد'];
        }
    }

    scan_music_folder();
    json_response(['results' => $results]);
}

if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $ids = isset($body['ids']) && is_array($body['ids']) ? array_map('intval', $body['ids']) : [(int)($body['id'] ?? 0)];
    $ids = array_filter($ids);
    if (!$ids) json_response(['error' => 'شناسه نامعتبر'], 400);

    $deleted = 0;
    $stmt = $pdo->prepare("SELECT filename FROM tracks WHERE id = ?");
    $del = $pdo->prepare("DELETE FROM tracks WHERE id = ?");
    foreach ($ids as $id) {
        $stmt->execute([$id]);
        $filename = $stmt->fetchColumn();
        if ($filename) {
            $path = MUSIC_DIR . '/' . $filename;
            if (is_file($path)) unlink($path);
            $artPath = art_file_path((string)$filename);
            if (is_file($artPath)) unlink($artPath);
            foreach (glob(DATA_DIR . '/share/' . $id . '-*.png') ?: [] as $f) @unlink($f);
            $del->execute([$id]);
            $deleted++;
        }
    }
    json_response(['ok' => true, 'deleted' => $deleted]);
}

if ($action === 'collection_get') {
    $c = find_collection((int)($_GET['id'] ?? 0), false);
    if (!$c) json_response(['error' => 'گروه پیدا نشد'], 404);
    json_response(['collection' => $c, 'track_ids' => array_map(fn($t) => (int)$t['id'], collection_track_rows((int)$c['id']))]);
}

if ($action === 'collection_save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 80);
    $desc = mb_substr(trim((string)($body['description'] ?? '')), 0, 400);
    if ($name === '') json_response(['error' => 'نام گروه را وارد کن'], 400);
    $published = empty($body['is_published']) ? 0 : 1;
    $id = (int)($body['id'] ?? 0);
    if ($id) {
        if (!find_collection($id, false)) json_response(['error' => 'گروه پیدا نشد'], 404);
        $pdo->prepare("UPDATE collections SET name = ?, description = ?, is_published = ? WHERE id = ?")->execute([$name, $desc, $published, $id]);
    } else {
        $pos = (int)$pdo->query("SELECT COALESCE(MAX(position), 0) + 1 FROM collections")->fetchColumn();
        $pdo->prepare("INSERT INTO collections (name, description, is_published, position) VALUES (?, ?, ?, ?)")->execute([$name, $desc, $published, $pos]);
        $id = (int)$pdo->lastInsertId();
    }
    if (isset($body['track_ids']) && is_array($body['track_ids'])) collection_set_tracks($id, $body['track_ids']);
    json_response(['ok' => true, 'id' => $id]);
}

if ($action === 'collection_add_tracks' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $id = (int)($body['id'] ?? 0);
    if (!find_collection($id, false)) json_response(['error' => 'گروه پیدا نشد'], 404);
    $existing = array_map(fn($t) => (int)$t['id'], collection_track_rows($id));
    collection_set_tracks($id, array_merge($existing, array_map('intval', (array)($body['track_ids'] ?? []))));
    json_response(['ok' => true, 'count' => count(collection_track_rows($id))]);
}

if ($action === 'collection_delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)(read_json_body()['id'] ?? 0);
    $pdo->prepare("DELETE FROM collections WHERE id = ?")->execute([$id]);
    json_response(['ok' => true]);
}

if ($action === 'collection_toggle' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)(read_json_body()['id'] ?? 0);
    $pdo->prepare("UPDATE collections SET is_published = 1 - is_published WHERE id = ?")->execute([$id]);
    json_response(['ok' => true]);
}

if ($action === 'collection_move' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $id = (int)($body['id'] ?? 0);
    $dir = ($body['dir'] ?? '') === 'up' ? -1 : 1;
    $ids = array_map('intval', $pdo->query("SELECT id FROM collections ORDER BY position ASC, id ASC")->fetchAll(PDO::FETCH_COLUMN));
    $i = array_search($id, $ids, true);
    if ($i !== false && isset($ids[$i + $dir])) {
        [$ids[$i], $ids[$i + $dir]] = [$ids[$i + $dir], $ids[$i]];
        $upd = $pdo->prepare("UPDATE collections SET position = ? WHERE id = ?");
        foreach ($ids as $pos => $cid) $upd->execute([$pos, $cid]);
    }
    json_response(['ok' => true]);
}

if ($action === 'update_track' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $id = (int)($body['id'] ?? 0);
    $stmt = $pdo->prepare("SELECT id FROM tracks WHERE id = ?");
    $stmt->execute([$id]);
    if (!$stmt->fetch()) json_response(['error' => 'آهنگ پیدا نشد'], 404);

    $title = trim($body['title'] ?? '');
    if ($title === '') json_response(['error' => 'عنوان نمی‌تواند خالی باشد'], 400);

    $lyrics = array_key_exists('lyrics', $body) && is_string($body['lyrics']) ? $body['lyrics'] : null;
    update_track_meta($id, $title, trim($body['artist'] ?? ''), trim($body['album'] ?? ''), $lyrics);
    json_response(['ok' => true]);
}

if ($action === 'update_art' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)($_POST['id'] ?? 0);
    if (!$id || empty($_FILES['art']) || $_FILES['art']['error'] !== UPLOAD_ERR_OK) {
        json_response(['error' => 'تصویر ارسال نشد'], 400);
    }
    $err = validate_art_upload($_FILES['art']['tmp_name'], (int)$_FILES['art']['size']);
    if ($err) json_response(['error' => $err], 400);

    $info = getimagesize($_FILES['art']['tmp_name']);
    if (!save_custom_art($id, $_FILES['art']['tmp_name'], $info['mime'])) {
        json_response(['error' => 'ذخیره تصویر ممکن نشد'], 500);
    }
    json_response(['ok' => true]);
}

if ($action === 'change_password' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $err = set_admin_password((int)$_SESSION['admin_id'], (string)($body['current'] ?? ''), (string)($body['new'] ?? ''));
    if ($err) json_response(['error' => $err], 400);
    json_response(['ok' => true]);
}

json_response(['error' => 'درخواست نامعتبر'], 400);
