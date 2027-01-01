<?php

namespace App\Jobs;

use App\Models\MobileDevice;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Services\Push\ExpoPushSender;
use App\Services\Push\PushResult;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/**
 * Pushes one alert to its recipient's phones. The browser twin is
 * SendPushNotification; each has its own delivery row, so one failing never
 * sends the other twice.
 */
class SendMobilePush implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 3;

    /** @var array<int, int> seconds between tries */
    public array $backoff = [30, 120];

    public function __construct(public readonly int $deliveryId) {}

    public function handle(ExpoPushSender $sender): void
    {
        $delivery = NotificationDelivery::query()->find($this->deliveryId);
        $notification = $delivery ? Notification::query()->withoutGlobalScopes()->find($delivery->notification_id) : null;

        if (! $delivery || ! $notification || $delivery->status === 'delivered') {
            return;
        }

        $devices = MobileDevice::query()->where('user_id', $notification->recipient_user_id)->get();
        $attempts = $delivery->attempts + 1;

        // Nobody to send to any more, or already read by the time this runs (a retry): don't buzz the phone.
        if ($devices->isEmpty() || ! $sender->enabled() || $notification->read_at !== null) {
            $delivery->update(['status' => 'skipped', 'attempts' => $attempts]);

            return;
        }

        $results = collect($sender->send($devices, $this->message($notification)));
        $sent = $results->filter(fn (PushResult $r) => $r->status === 'sent')->keys();
        $expired = $results->filter(fn (PushResult $r) => $r->status === 'expired')->keys();
        $retryable = $results->contains(fn (PushResult $r) => $r->status === 'failed');

        MobileDevice::query()->whereIn('id', $expired)->delete();
        MobileDevice::query()->whereIn('id', $sent)->update(['last_used_at' => now()]);

        $delivery->update([
            'status' => $sent->isNotEmpty() ? 'delivered' : ($retryable ? 'failed' : 'skipped'),
            'attempts' => $attempts,
            'delivered_at' => $sent->isNotEmpty() ? now() : null,
        ]);

        if ($sent->isEmpty() && $retryable && $this->attempts() < $this->tries) {
            $this->release($this->backoff[$this->attempts() - 1] ?? 120);
        }
    }

    /**
     * The title only. Unlike browser push, this isn't encrypted end to end: it passes
     * through Expo, Google and Apple, and shows on a locked phone. The body can hold a
     * reason for sick leave or a manager's remark, so that is read inside the app.
     *
     * @return array<string, mixed>
     */
    private function message(Notification $notification): array
    {
        $about = (array) $notification->getAttribute('data');

        return [
            'title' => $notification->title,
            'badge' => Notification::query()->withoutGlobalScopes()
                ->where('recipient_user_id', $notification->recipient_user_id)
                ->whereNull('read_at')
                ->count(),
            // Enough for a tap to open the right screen; the app loads the rest.
            'data' => array_filter([
                'notification_id' => $notification->id,
                'type' => $notification->notification_type,
                'request_id' => $about['request_id'] ?? null,
                'employee_id' => $about['employee_id'] ?? null,
            ]),
        ];
    }
}
