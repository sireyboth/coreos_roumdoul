<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // Web Push to phones and computers, even when the app is closed. Generate
    // the key pair once with `php artisan webpush:vapid` — changing it later
    // signs everyone out of push until they turn it on again.
    'webpush' => [
        'public_key' => env('VAPID_PUBLIC_KEY'),
        'private_key' => env('VAPID_PRIVATE_KEY'),
        // Push services contact this if something goes wrong with our pushes.
        'subject' => env('VAPID_SUBJECT') ?: 'mailto:'.env('MAIL_FROM_ADDRESS', 'hello@example.com'),
    ],

    // Push to the phone app, through Expo's push service (ExpoPushSender).
    // The Firebase and Apple keys are kept in the Expo account, not here.
    // access_token: only once "enhanced push security" is on in that account.
    'expo_push' => [
        'enabled' => env('EXPO_PUSH_ENABLED', true),
        'access_token' => env('EXPO_ACCESS_TOKEN'),
    ],

    // Help assistant (AiAssistantController). The key stays on the server.
    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'model' => env('ANTHROPIC_MODEL', 'claude-haiku-5-5'),
    ],

    // One Telegram bot for every company (made with @BotFather); each company
    // links its own group to it (TelegramGroupController). Empty token = off.
    // webhook_secret: Telegram sends it back on every update, so only Telegram
    // can reach the public webhook. Register it with: php artisan telegram:webhook
    'telegram' => [
        'bot_token' => env('TELEGRAM_BOT_TOKEN'),
        'bot_username' => env('TELEGRAM_BOT_USERNAME'),
        'webhook_secret' => env('TELEGRAM_WEBHOOK_SECRET'),
        // Posts go on their own queue so a burst never delays phone pushes.
        // A worker must listen to it: php artisan queue:work --queue=default,telegram
        'queue' => env('TELEGRAM_QUEUE', 'telegram'),
    ],

];
