<?php
// نمونه تنظیمات API — این فایل را بیرون از public_html با نام goldyab-api-config.php کپی کنید
// مثال مسیر در DirectAdmin: /home/USER/domains/goldyab.amin.ovh/goldyab-api-config.php
// مقادیر واقعی را در مخزن قرار ندهید.
return [
    'dsn' => 'mysql:host=localhost;dbname=USER_goldyab;charset=utf8mb4',
    'user' => 'USER_goldyab',
    'pass' => 'DB_PASSWORD_HERE',
    'allowed_origins' => ['https://kevinmehr1980-glitch.github.io'],
    'ingest_token' => 'A_LONG_RANDOM_TOKEN_FOR_HTTP_INGEST',
    'history_days' => 30,
];
