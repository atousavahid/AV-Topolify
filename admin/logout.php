<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/auth.php';
if (csrf_valid($_GET['csrf'] ?? null)) admin_logout();
header('Location: login.php');
exit;
