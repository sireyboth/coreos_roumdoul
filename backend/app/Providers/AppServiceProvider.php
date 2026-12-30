<?php

namespace App\Providers;

use App\Jobs\SendTelegramMessage;
use App\Models\PlatformAdmin;
use App\Services\Attendance\AttendanceRecorder;
use App\Services\Push\PushSender;
use App\Services\Push\WebPushSender;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // One per request (or job): it caches which months are locked, and
        // that answer must not outlive the request that asked.
        $this->app->scoped(AttendanceRecorder::class);

        $this->app->bind(PushSender::class, WebPushSender::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // A deactivated account is cut off at once, not only at its next sign-in:
        // its tokens stop working on every request. Platform admins keep a
        // status instead of company users' is_active.
        Sanctum::authenticateAccessTokensUsing(
            fn (PersonalAccessToken $token, bool $isValid) => $isValid && ($token->tokenable instanceof PlatformAdmin
                ? $token->tokenable->status === 'active'
                : ($token->tokenable?->is_active ?? false)),
        );

        // Sign-in attempts. Employee IDs are easy to guess (E-001, E-002...), so
        // guessing passwords must be slow: a few tries a minute per person+device,
        // and a looser cap per device so one office isn't locked out by shared wifi.
        RateLimiter::for('login', function (Request $request) {
            $who = mb_strtolower(trim((string) ($request->input('email') ?: $request->input('company').'|'.$request->input('employee_id'))));
            $tooMany = fn (Request $request, array $headers) => response()->json(
                ['message' => __('Too many sign-in attempts. Please wait a minute and try again.')],
                429,
                $headers,
            );

            return [
                Limit::perMinute(8)->by($who.'|'.$request->ip())->response($tooMany),
                Limit::perMinute(60)->by($request->ip())->response($tooMany),
            ];
        });

        // Telegram posts (SendTelegramMessage), kept under Telegram's own limits —
        // ~20 a minute into one group, ~30 a second for one bot — so a busy
        // hour queues politely instead of being refused.
        RateLimiter::for('telegram', fn (SendTelegramMessage $job) => [
            Limit::perMinute(18)->by('telegram-group:'.$job->groupId),
            Limit::perSecond(25)->by('telegram-bot'),
        ]);
    }
}
