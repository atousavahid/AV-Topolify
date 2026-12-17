<?php
require_once __DIR__ . '/config.php';

$id = (int)($_GET['id'] ?? 0);
header('Location: ' . ($id > 0 ? 'index.php?t=' . $id : 'index.php'), true, 301);
exit;
