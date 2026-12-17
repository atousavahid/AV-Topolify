<?php
const ID3_MAX_TAG_BYTES = 12 * 1024 * 1024;

function read_track_metadata(string $path): array {
    $meta = [
        'title'    => pathinfo($path, PATHINFO_FILENAME),
        'artist'   => 'Unknown Artist',
        'album'    => '',
        'duration' => 0,
        'art'      => null,
    ];

    $fh = @fopen($path, 'rb');
    if (!$fh) return $meta;
    $fileSize = (int)filesize($path);

    $header = fread($fh, 10);
    $tagSize = 0;
    $parsed = ['title' => null, 'artist' => null, 'album' => null, 'art' => null];

    if (strlen($header) === 10 && substr($header, 0, 3) === 'ID3') {
        $declared = synchsafe_to_int(substr($header, 6, 4));
        $tagSize = min($declared, max(0, $fileSize - 10));
        $major = ord($header[3]);
        $readLen = min($tagSize, ID3_MAX_TAG_BYTES);
        $frames = $readLen > 0 ? (string)fread($fh, $readLen) : '';
        $parsed = parse_id3v2_frames($frames, $major);
        if ($parsed['title'])  $meta['title']  = $parsed['title'];
        if ($parsed['artist']) $meta['artist'] = $parsed['artist'];
        if ($parsed['album'])  $meta['album']  = $parsed['album'];
        if ($parsed['art'])    $meta['art']    = $parsed['art'];
        $tagSize += 10;
    }

    $hasV1 = false;
    if ($fileSize >= 128) {
        fseek($fh, -128, SEEK_END);
        $tail = (string)fread($fh, 128);
        if (substr($tail, 0, 3) === 'TAG') {
            $hasV1 = true;
            $v1Title  = trim(str_replace("\0", '', substr($tail, 3, 30)));
            $v1Artist = trim(str_replace("\0", '', substr($tail, 33, 30)));
            if ($v1Title && empty($parsed['title']))   $meta['title']  = $v1Title;
            if ($v1Artist && empty($parsed['artist'])) $meta['artist'] = $v1Artist;
        }
    }

    if ($meta['artist'] === 'Unknown Artist' && strpos($meta['title'], ' - ') !== false) {
        [$a, $t] = array_map('trim', explode(' - ', $meta['title'], 2));
        if ($a && $t) { $meta['artist'] = $a; $meta['title'] = $t; }
    }

    $meta['duration'] = estimate_mp3_duration($fh, $tagSize, $fileSize, $hasV1 ? 128 : 0);
    fclose($fh);
    return $meta;
}

function synchsafe_to_int(string $bytes): int {
    $b = array_map('ord', str_split($bytes));
    return (($b[0] & 0x7F) << 21) | (($b[1] & 0x7F) << 14) | (($b[2] & 0x7F) << 7) | ($b[3] & 0x7F);
}

function parse_id3v2_frames(string $data, int $major = 3): array {
    $out = ['title' => null, 'artist' => null, 'album' => null, 'art' => null];
    $len = strlen($data);
    $pos = 0;
    while ($pos + 10 <= $len) {
        $id = substr($data, $pos, 4);
        if ($id === "\0\0\0\0" || !preg_match('/^[A-Z0-9]{4}$/', $id)) break;
        $sizeBytes = substr($data, $pos + 4, 4);
        $size = $major >= 4 ? synchsafe_to_int($sizeBytes) : (int)unpack('N', $sizeBytes)[1];
        if ($size <= 0 || $pos + 10 + $size > $len) break;
        $body = substr($data, $pos + 10, $size);

        if ($id === 'TIT2' && !$out['title'])  $out['title']  = decode_id3_text($body);
        if ($id === 'TPE1' && !$out['artist']) $out['artist'] = decode_id3_text($body);
        if ($id === 'TALB' && !$out['album'])  $out['album']  = decode_id3_text($body);
        if ($id === 'APIC' && !$out['art'])    $out['art']    = decode_apic($body);

        $pos += 10 + $size;
    }
    return $out;
}

function decode_id3_text(string $body): string {
    if ($body === '') return '';
    $enc = ord($body[0]);
    $text = substr($body, 1);
    switch ($enc) {
        case 1: $text = @iconv('UTF-16', 'UTF-8//IGNORE', $text); break;
        case 2: $text = @iconv('UTF-16BE', 'UTF-8//IGNORE', $text); break;
        case 3: break;
        default:
            if (preg_match('//u', $text)) break;
            $text = @iconv('Windows-1256', 'UTF-8//IGNORE', $text) ?: @iconv('ISO-8859-1', 'UTF-8//IGNORE', $text);
    }
    return trim(str_replace("\0", '', (string)$text));
}

function decode_apic(string $body): ?array {
    if ($body === '') return null;
    $enc = ord($body[0]);
    $rest = substr($body, 1);
    $nullPos = strpos($rest, "\0");
    if ($nullPos === false) return null;
    $mime = substr($rest, 0, $nullPos);
    $rest = substr($rest, $nullPos + 1);
    if (strlen($rest) < 2) return null;
    $rest = substr($rest, 1);
    if ($enc === 1 || $enc === 2) {
        $descEnd = strpos($rest, "\0\0");
        $descEnd = $descEnd !== false ? $descEnd + 2 : 0;
    } else {
        $descEnd = strpos($rest, "\0");
        $descEnd = $descEnd !== false ? $descEnd + 1 : 0;
    }
    $imgData = substr($rest, $descEnd);
    if (strlen($imgData) < 100) return null;
    return ['mime' => $mime ?: 'image/jpeg', 'data' => $imgData];
}

function estimate_mp3_duration($fh, int $tagSize, int $fileSize, int $trailerBytes = 0): int {
    $br = [
        0 => [1 => [0,32,64,96,128,160,192,224,256,288,320,352,384,416,448,0],
              2 => [0,32,48,56,64,80,96,112,128,160,192,224,256,320,384,0],
              3 => [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0]],
        1 => [1 => [0,32,48,56,64,80,96,112,128,144,160,176,192,224,256,0],
              2 => [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0],
              3 => [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0]],
    ];
    $rates = [3 => [44100, 48000, 32000], 2 => [22050, 24000, 16000], 0 => [11025, 12000, 8000]];

    fseek($fh, $tagSize);
    $buf = (string)fread($fh, 131072);
    $n = strlen($buf);
    for ($i = 0; $i + 4 < $n; $i++) {
        if (ord($buf[$i]) !== 0xFF || (ord($buf[$i + 1]) & 0xE0) !== 0xE0) continue;
        $b1 = ord($buf[$i + 1]);
        $b2 = ord($buf[$i + 2]);
        $b3 = ord($buf[$i + 3]);
        $ver = ($b1 >> 3) & 3;
        $layer = (3 - (($b1 >> 1) & 3)) + 1;
        if ($ver === 1 || $layer > 3) continue;
        $brIdx = ($b2 >> 4) & 15;
        $srIdx = ($b2 >> 2) & 3;
        if ($brIdx === 0 || $brIdx === 15 || $srIdx === 3) continue;

        $vIdx = $ver === 3 ? 0 : 1;
        $bitrate = $br[$vIdx][$layer][$brIdx] * 1000;
        $sampleRate = $rates[$ver][$srIdx];
        $samplesPerFrame = $layer === 1 ? 384 : (($layer === 3 && $ver !== 3) ? 576 : 1152);
        $mono = (($b3 >> 6) & 3) === 3;

        $xingOff = $i + 4 + ($ver === 3 ? ($mono ? 17 : 32) : ($mono ? 9 : 17));
        $tag = substr($buf, $xingOff, 4);
        if ($tag === 'Xing' || $tag === 'Info') {
            $flags = unpack('N', substr($buf, $xingOff + 4, 4))[1] ?? 0;
            if ($flags & 1) {
                $frames = unpack('N', substr($buf, $xingOff + 8, 4))[1] ?? 0;
                if ($frames > 0) return (int)round($frames * $samplesPerFrame / $sampleRate);
            }
        }
        if (substr($buf, $i + 36, 4) === 'VBRI') {
            $frames = unpack('N', substr($buf, $i + 14, 4))[1] ?? 0;
            if ($frames > 0) return (int)round($frames * $samplesPerFrame / $sampleRate);
        }

        $audioBytes = max(0, $fileSize - $tagSize - $trailerBytes - $i);
        return $bitrate > 0 ? (int)round(($audioBytes * 8) / $bitrate) : 0;
    }
    return 0;
}

function read_other_duration(string $path, string $ext): int {
    try {
        $fh = @fopen($path, 'rb');
        if (!$fh) return 0;
        $size = (int)filesize($path);
        $d = 0;
        switch ($ext) {
            case 'wav':  $d = wav_duration($fh, $size); break;
            case 'flac': $d = flac_duration($fh); break;
            case 'ogg':  $d = ogg_duration($fh, $size); break;
            case 'm4a':  $d = mp4_duration($fh, $size); break;
        }
        fclose($fh);
        return max(0, (int)round($d));
    } catch (Throwable $e) {
        return 0;
    }
}

function wav_duration($fh, int $size): float {
    fseek($fh, 12);
    $byteRate = 0;
    $dataLen = 0;
    while (!feof($fh)) {
        $h = fread($fh, 8);
        if (strlen($h) < 8) break;
        $id = substr($h, 0, 4);
        $len = unpack('V', substr($h, 4, 4))[1];
        if ($id === 'fmt ') {
            $fmt = fread($fh, min($len, 16));
            if (strlen($fmt) >= 16) $byteRate = unpack('V', substr($fmt, 8, 4))[1];
            if ($len > 16) fseek($fh, $len - 16, SEEK_CUR);
        } elseif ($id === 'data') {
            $dataLen = min($len, max(0, $size - ftell($fh)));
            break;
        } else {
            fseek($fh, $len + ($len & 1), SEEK_CUR);
        }
    }
    return $byteRate > 0 ? $dataLen / $byteRate : 0;
}

function flac_duration($fh): float {
    fseek($fh, 0);
    if (fread($fh, 4) !== 'fLaC') return 0;
    $h = fread($fh, 4);
    $info = fread($fh, 34);
    if (strlen($info) < 34) return 0;
    $bits = unpack('N2', substr($info, 10, 8));
    $sampleRate = ($bits[1] >> 12) & 0xFFFFF;
    $totalSamples = (($bits[1] & 0xF) << 32) | $bits[2];
    return $sampleRate > 0 ? $totalSamples / $sampleRate : 0;
}

function ogg_duration($fh, int $size): float {
    fseek($fh, 0);
    $head = (string)fread($fh, 512);
    $rate = 0; $preSkip = 0;
    if (($p = strpos($head, "\x01vorbis")) !== false) {
        $rate = unpack('V', substr($head, $p + 12, 4))[1] ?? 0;
    } elseif (($p = strpos($head, 'OpusHead')) !== false) {
        $preSkip = unpack('v', substr($head, $p + 10, 2))[1] ?? 0;
        $rate = 48000;
    }
    if ($rate <= 0) return 0;
    $readFrom = max(0, $size - 65536);
    fseek($fh, $readFrom);
    $tail = (string)fread($fh, 65536);
    $pos = strrpos($tail, 'OggS');
    if ($pos === false || strlen($tail) < $pos + 14) return 0;
    $g = unpack('P', substr($tail, $pos + 6, 8))[1] ?? 0;
    if ($g <= 0 || $g > PHP_INT_MAX / 2) return 0;
    return max(0, $g - $preSkip) / $rate;
}

function mp4_duration($fh, int $size): float {
    $walk = function (int $start, int $end) use ($fh, &$walk): float {
        $pos = $start;
        while ($pos + 8 <= $end) {
            fseek($fh, $pos);
            $h = fread($fh, 8);
            if (strlen($h) < 8) return 0;
            $len = unpack('N', substr($h, 0, 4))[1];
            $type = substr($h, 4, 4);
            $hdr = 8;
            if ($len === 1) { $ext = fread($fh, 8); $len = unpack('J', $ext)[1]; $hdr = 16; }
            elseif ($len === 0) { $len = $end - $pos; }
            if ($len < $hdr) return 0;
            if ($type === 'moov') return $walk($pos + $hdr, min($end, $pos + $len));
            if ($type === 'mvhd') {
                $v = ord((string)fread($fh, 1));
                fread($fh, 3);
                if ($v === 1) { fread($fh, 16); $ts = unpack('N', (string)fread($fh, 4))[1]; $dur = unpack('J', (string)fread($fh, 8))[1]; }
                else          { fread($fh, 8);  $ts = unpack('N', (string)fread($fh, 4))[1]; $dur = unpack('N', (string)fread($fh, 4))[1]; }
                return $ts > 0 ? $dur / $ts : 0;
            }
            $pos += $len;
        }
        return 0;
    };
    return $walk(0, $size);
}
