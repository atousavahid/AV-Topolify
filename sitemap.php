<?php
require_once __DIR__ . '/config.php';

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
echo '  <url><loc>' . h(abs_url('index.php')) . '</loc></url>' . "\n";
if (INDEX_TRACK_PAGES) {
    scan_music_folder();
    foreach (db()->query("SELECT id, mtime FROM tracks ORDER BY id LIMIT 5000") as $t) {
        echo '  <url><loc>' . h(track_page_url((int)$t['id'])) . '</loc><lastmod>' . gmdate('Y-m-d', (int)$t['mtime'] ?: time()) . '</lastmod></url>' . "\n";
    }
    foreach (collections_overview(true) as $c) echo '  <url><loc>' . h($c['share_url']) . '</loc></url>' . "\n";
}
echo '</urlset>' . "\n";
