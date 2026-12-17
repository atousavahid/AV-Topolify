<?php
require_once __DIR__ . '/../config.php';

$id = (int)($_GET['id'] ?? 0);
$t = find_track($id);
if (!$t) { http_response_code(404); exit; }

$fallback = function () use ($t) {
    header('Location: ' . (!empty($t['has_art']) ? 'art.php?id=' . (int)$t['id'] : '../assets/img/icon-512.png'), true, 302);
    exit;
};
if (!function_exists('imagecreatetruecolor') || !function_exists('imagettftext')) $fallback();

$cacheDir = DATA_DIR . '/share';
if (!is_dir($cacheDir)) @mkdir($cacheDir, 0775, true);
$key = md5($t['title'] . '|' . $t['artist'] . '|' . $t['art_v'] . '|' . (int)$t['has_art'] . '|v4');
$file = "$cacheDir/{$id}-{$key}.png";

if (!is_file($file)) {
    $W = 1200; $H = 630;
    $img = imagecreatetruecolor($W, $H);
    imagealphablending($img, true);
    imagesavealpha($img, true);

    $art = null;
    $artPath = !empty($t['has_art']) ? art_file_path($t['filename']) : '';
    if ($artPath && is_file($artPath)) $art = @imagecreatefromjpeg($artPath) ?: null;

    if ($art) {
        $tiny = imagecreatetruecolor(48, 25);
        imagecopyresampled($tiny, $art, 0, 0, 0, 0, 48, 25, imagesx($art), imagesy($art));
        imagecopyresampled($img, $tiny, 0, 0, 0, 0, $W, $H, 48, 25);
        imagedestroy($tiny);
        for ($i = 0; $i < 6; $i++) imagefilter($img, IMG_FILTER_GAUSSIAN_BLUR);
    } else {
        for ($y = 0; $y < $H; $y++) {
            $c = imagecolorallocate($img, 18 + (int)($y / $H * 10), 60 - (int)($y / $H * 30), 40 - (int)($y / $H * 15));
            imageline($img, 0, $y, $W, $y, $c);
        }
    }
    imagefilledrectangle($img, 0, 0, $W, $H, imagecolorallocatealpha($img, 0, 0, 0, 60));

    $cs = 440; $cx = 90; $cy = 95;
    for ($i = 18; $i >= 1; $i--) {
        imagefilledrectangle($img, $cx - $i + 8, $cy - $i + 18, $cx + $cs + $i + 8, $cy + $cs + $i + 18,
            imagecolorallocatealpha($img, 0, 0, 0, 122 + (int)($i * 0.2)));
    }
    if ($art) {
        imagecopyresampled($img, $art, $cx, $cy, 0, 0, $cs, $cs, imagesx($art), imagesy($art));
        imagedestroy($art);
    } else {
        for ($yy = 0; $yy < $cs; $yy++) {
            $k = $yy / $cs;
            imageline($img, $cx, $cy + $yy, $cx + $cs, $cy + $yy,
                imagecolorallocate($img, (int)(29 - 15 * $k), (int)(150 - 90 * $k), (int)(70 - 35 * $k)));
        }
        $mx = $cx + intdiv($cs, 2); $my = $cy + intdiv($cs, 2);
        imagefilledellipse($img, $mx, $my, 190, 190, imagecolorallocatealpha($img, 255, 255, 255, 90));
        imagefilledpolygon($img, [$mx - 28, $my - 48, $mx - 28, $my + 48, $mx + 54, $my], imagecolorallocate($img, 255, 255, 255));
    }

    $font = __DIR__ . '/../assets/fonts/DejaVuSans-Bold.ttf';
    $white = imagecolorallocate($img, 255, 255, 255);
    $grey  = imagecolorallocate($img, 200, 200, 200);
    $green = imagecolorallocate($img, 29, 185, 84);
    $x = 600; $maxW = 520;

    $mx0 = $x + 24; $my0 = 108;
    imagefilledellipse($img, $mx0, $my0, 48, 48, imagecolorallocate($img, 18, 201, 164));
    imagesetthickness($img, 4);
    imagearc($img, $mx0, $my0, 34, 34, 0, 360, $white);
    imagesetthickness($img, 1);
    foreach ([[8, -9], [14, -4], [20, 1], [12, 6], [7, 11]] as [$bh, $bx]) {
        imagefilledrectangle($img, $mx0 + $bx - 1, $my0 - intdiv($bh, 2), $mx0 + $bx + 1, $my0 + intdiv($bh, 2), $white);
    }
    imagettftext($img, 22, 0, $x + 62, 118, $white, $font, strtoupper(APP_NAME));

    $latin = fn(string $s) => $s === '' || preg_match('/^[\x{0020}-\x{024F}\x{2010}-\x{2027}]+$/u', $s) === 1;
    $wrap = function (string $text, int $size, int $maxW, int $maxLines) use ($font): array {
        $lines = []; $cur = '';
        foreach (preg_split('/\s+/u', $text) as $w) {
            $try = $cur === '' ? $w : "$cur $w";
            $bb = imagettfbbox($size, 0, $font, $try);
            if (($bb[2] - $bb[0]) > $maxW && $cur !== '') { $lines[] = $cur; $cur = $w; } else { $cur = $try; }
        }
        if ($cur !== '') $lines[] = $cur;
        if (count($lines) > $maxLines) {
            $lines = array_slice($lines, 0, $maxLines);
            $lines[$maxLines - 1] = rtrim($lines[$maxLines - 1], ' .,') . '…';
        }
        return $lines;
    };

    $y = 215;
    if ($latin($t['title']) && $latin($t['artist'])) {
        foreach ($wrap($t['title'], 40, $maxW, 3) as $ln) { imagettftext($img, 40, 0, $x, $y, $white, $font, $ln); $y += 58; }
        $y += 10;
        foreach ($wrap($t['artist'], 26, $maxW, 2) as $ln) { imagettftext($img, 26, 0, $x, $y, $grey, $font, $ln); $y += 40; }
    } else {
        imagettftext($img, 30, 0, $x, $y + 10, $white, $font, 'Listen now');
        $y += 60;
    }

    mt_srand(crc32('topolify' . $id));
    $bx = $x; $by = 540; $bars = 34; $bw = 8; $gap = 7;
    for ($i = 0; $i < $bars; $i++) {
        $bh = mt_rand(14, 70);
        imagefilledrectangle($img, $bx, $by - $bh, $bx + $bw - 1, $by, $white);
        $bx += $bw + $gap;
    }
    mt_srand();

    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    imagepng($img, $tmp, 6);
    imagedestroy($img);
    @rename($tmp, $file);
    foreach (glob("$cacheDir/{$id}-*.png") ?: [] as $old) if ($old !== $file) @unlink($old);
}

if (!is_file($file)) $fallback();
$etag = '"' . $key . '"';
header('Content-Type: image/png');
header('ETag: ' . $etag);
header('Cache-Control: public, max-age=86400');
header('X-Content-Type-Options: nosniff');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
header('Content-Length: ' . filesize($file));
readfile($file);
