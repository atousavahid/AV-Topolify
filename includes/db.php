<?php
define('DATA_DIR', __DIR__ . '/../data');
define('DB_PATH', DATA_DIR . '/app.db');
define('MUSIC_DIR', realpath(__DIR__ . '/../music') ?: __DIR__ . '/../music');
define('SCHEMA_VERSION', 5);

if (!is_dir(DATA_DIR)) mkdir(DATA_DIR, 0775, true);
if (!is_dir(MUSIC_DIR)) mkdir(MUSIC_DIR, 0775, true);

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new PDO('sqlite:' . DB_PATH);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA busy_timeout = 5000');
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA synchronous = NORMAL');
        $pdo->exec('PRAGMA foreign_keys = ON');
        $version = (int)$pdo->query('PRAGMA user_version')->fetchColumn();
        if ($version < SCHEMA_VERSION) migrate_schema($pdo, $version);
        maybe_cleanup($pdo);
    }
    return $pdo;
}

function column_exists(PDO $pdo, string $table, string $column): bool {
    foreach ($pdo->query("PRAGMA table_info($table)")->fetchAll() as $c) {
        if ($c['name'] === $column) return true;
    }
    return false;
}

function migrate_schema(PDO $pdo, int $from): void {
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        if ((int)$pdo->query('PRAGMA user_version')->fetchColumn() >= SCHEMA_VERSION) {
            $pdo->exec('COMMIT');
            return;
        }

        $pdo->exec("CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uid TEXT UNIQUE NOT NULL,
            username TEXT,
            password_hash TEXT,
            is_admin INTEGER NOT NULL DEFAULT 0,
            must_change_password INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )");
        if (!column_exists($pdo, 'users', 'must_change_password')) {
            $pdo->exec("ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0");
        }

        $pdo->exec("CREATE TABLE IF NOT EXISTS login_attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            identifier TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_login_attempts_identifier ON login_attempts(identifier, created_at)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS rate_limits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            k TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_rate_limits_k ON rate_limits(k, created_at)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS tracks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL DEFAULT 'Unknown Artist',
            album TEXT NOT NULL DEFAULT '',
            duration INTEGER NOT NULL DEFAULT 0,
            filesize INTEGER NOT NULL DEFAULT 0,
            has_art INTEGER NOT NULL DEFAULT 0,
            mtime INTEGER NOT NULL DEFAULT 0,
            plays INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )");
        if (!column_exists($pdo, 'tracks', 'shares')) {
            $pdo->exec("ALTER TABLE tracks ADD COLUMN shares INTEGER NOT NULL DEFAULT 0");
        }
        if (!column_exists($pdo, 'tracks', 'art_v')) {
            $pdo->exec("ALTER TABLE tracks ADD COLUMN art_v INTEGER NOT NULL DEFAULT 0");
        }
        if (!column_exists($pdo, 'tracks', 'lyrics')) {
            $pdo->exec("ALTER TABLE tracks ADD COLUMN lyrics TEXT NOT NULL DEFAULT ''");
        }
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_tracks_created ON tracks(created_at)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS playlists (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_playlists_user ON playlists(user_id)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS playlist_tracks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            playlist_id INTEGER NOT NULL,
            track_id INTEGER NOT NULL,
            position INTEGER NOT NULL DEFAULT 0,
            added_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
            UNIQUE(playlist_id, track_id)
        )");

        $pdo->exec("CREATE TABLE IF NOT EXISTS likes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            track_id INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
            UNIQUE(user_id, track_id)
        )");

        $pdo->exec("CREATE TABLE IF NOT EXISTS collections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            position INTEGER NOT NULL DEFAULT 0,
            is_published INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )");
        $pdo->exec("CREATE TABLE IF NOT EXISTS collection_tracks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            collection_id INTEGER NOT NULL,
            track_id INTEGER NOT NULL,
            position INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
            UNIQUE(collection_id, track_id)
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_collection_tracks ON collection_tracks(collection_id, position)");

        try { $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_username ON users(username) WHERE is_admin = 1"); }
        catch (Throwable $e) { error_log('admin username index skipped: ' . $e->getMessage()); }

        seed_admin_if_missing($pdo);

        $pdo->exec('PRAGMA user_version = ' . SCHEMA_VERSION);
        $pdo->exec('COMMIT');
    } catch (Throwable $e) {
        $pdo->exec('ROLLBACK');
        throw $e;
    }
}

function seed_admin_if_missing(PDO $pdo): void {
    if ((int)$pdo->query("SELECT COUNT(*) FROM users WHERE is_admin = 1")->fetchColumn() > 0) return;

    $password = rtrim(strtr(base64_encode(random_bytes(12)), '+/', 'Ab'), '=');
    $pdo->prepare("INSERT INTO users (uid, username, password_hash, is_admin, must_change_password) VALUES (?, 'admin', ?, 1, 1)")
        ->execute(['admin-' . bin2hex(random_bytes(6)), password_hash($password, PASSWORD_DEFAULT)]);

    $note = "Topolify - initial admin account\n"
          . "Username: admin\n"
          . "Password: {$password}\n\n"
          . "Log in at /admin/login.php. You will be forced to choose a new password,\n"
          . "and this file is deleted automatically afterwards.\n";
    @file_put_contents(DATA_DIR . '/INITIAL_ADMIN_PASSWORD.txt', $note, LOCK_EX);
    @chmod(DATA_DIR . '/INITIAL_ADMIN_PASSWORD.txt', 0600);
    error_log('Topolify: created initial admin account; password saved in data/INITIAL_ADMIN_PASSWORD.txt');
}

function clear_initial_password_file(): void {
    $f = DATA_DIR . '/INITIAL_ADMIN_PASSWORD.txt';
    if (is_file($f)) @unlink($f);
}

function maybe_cleanup(PDO $pdo): void {
    if (mt_rand(1, 200) !== 1) return;
    try {
        $pdo->prepare("DELETE FROM login_attempts WHERE created_at < ?")->execute([time() - 3600]);
        $pdo->prepare("DELETE FROM rate_limits WHERE created_at < ?")->execute([time() - 86400]);
        $pdo->exec("DELETE FROM users WHERE is_admin = 0
                    AND created_at < datetime('now', '-14 days')
                    AND id NOT IN (SELECT user_id FROM likes)
                    AND id NOT IN (SELECT user_id FROM playlists)");
    } catch (Throwable $e) {
        error_log('cleanup failed: ' . $e->getMessage());
    }
}

function rate_limit_allow(string $key, int $max, int $windowSeconds): bool {
    $pdo = db();
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM rate_limits WHERE k = ? AND created_at > ?");
    $stmt->execute([$key, time() - $windowSeconds]);
    if ((int)$stmt->fetchColumn() >= $max) return false;
    $pdo->prepare("INSERT INTO rate_limits (k, created_at) VALUES (?, ?)")->execute([$key, time()]);
    return true;
}

function current_user(bool $create = false): ?array {
    $uid = $_COOKIE['mu_uid'] ?? '';
    $valid = is_string($uid) && preg_match('/^[a-f0-9\-]{16,64}$/', $uid) === 1;
    $pdo = db();

    if ($valid) {
        $stmt = $pdo->prepare("SELECT * FROM users WHERE uid = ? AND is_admin = 0");
        $stmt->execute([$uid]);
        $user = $stmt->fetch();
        if ($user) return $user;
    }
    if (!$create) return null;

    if (!rate_limit_allow('guest:' . client_ip(), 30, 3600)) {
        json_response(['error' => 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کن.'], 429);
    }
    if (!$valid) {
        $uid = bin2hex(random_bytes(16));
        setcookie('mu_uid', $uid, [
            'expires'  => time() + 60 * 60 * 24 * 365 * 2,
            'path'     => '/',
            'secure'   => is_https(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        $_COOKIE['mu_uid'] = $uid;
    }
    $pdo->prepare("INSERT OR IGNORE INTO users (uid, username) VALUES (?, 'Guest')")->execute([$uid]);
    $stmt = $pdo->prepare("SELECT * FROM users WHERE uid = ?");
    $stmt->execute([$uid]);
    return $stmt->fetch() ?: null;
}
