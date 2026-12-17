<div align="center">

<img src="assets/img/og-default.png" alt="AV-Topolify" width="720" />

# AV-Topolify

**A self-hosted music player built with PHP, SQLite and vanilla JavaScript, with playlists, an equalizer, offline playback and song sharing.**

[**Live Demo**](https://topolify.ir) · [GitHub](https://github.com/atousavahid)

![PHP](https://img.shields.io/badge/PHP_8-777BB4?style=flat-square&logo=php&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=flat-square&logo=pwa&logoColor=white)

</div>

## Features

- Queue, shuffle, repeat, sleep timer and playback speed
- Equalizer and full-screen player with lyrics
- Playlists and liked songs without sign-up
- Offline playback and PWA installation
- Lock screen and media key controls
- Share links for songs and playlists with generated banners
- Admin panel for uploads, metadata, covers and collections
- MP3, OGG, WAV, M4A and FLAC support
- Self-hosted assets with no third-party requests
- Persian (RTL) interface

## Requirements

- PHP 8.x with `pdo_sqlite`, `mbstring` and `fileinfo`
- `gd` with FreeType (optional, for share banners)
- Apache (nginx needs equivalent access rules for `data/`, `includes/` and `config.php`)
- HTTPS for offline playback and PWA installation

## Installation

```bash
git clone https://github.com/atousavahid/AV-Topolify.git
cd AV-Topolify
php -S localhost:8000
```

The built-in PHP server ignores `.htaccess`, so use it for local testing only.

On the first visit an `admin` account is created with a random password, saved in `data/INITIAL_ADMIN_PASSWORD.txt`. Log in at `/admin/login.php` and set a new password.

Add music through the admin panel or copy files into `music/` using the `Artist - Title.mp3` naming format.

## Configuration

Create `config.local.php` in the project root to override the defaults. It is ignored by Git.

```php
<?php
define('APP_URL', 'https://example.com');
define('INDEX_TRACK_PAGES', false);
```

Set `APP_URL` to your own domain, or to an empty string to detect it automatically. Keep `INDEX_TRACK_PAGES` disabled if your library is private or contains music you do not have the right to publish.

## Project structure

```text
AV-Topolify/
├── admin/       # Admin panel
├── api/         # Streaming, playlists, likes and sharing
├── assets/      # CSS, JavaScript, fonts and images
├── data/        # SQLite database, covers and logs (not committed)
├── includes/    # Database, authentication and helpers
├── music/       # Audio files (not committed)
├── config.php   # Default settings
└── sw.js        # Service worker
```

## Author

**Atousa Vahid** · [@atousavahid](https://github.com/atousavahid)
