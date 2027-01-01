<?php

namespace App\Jobs;

use App\Models\MobileDevice;
use App\Services\Push\ExpoPushSender;
use App\Services\Push\PushResult;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/** Some time after a push: asks what became of it, and forgets phones the app was removed from. */
class CheckExpoPushReceipts implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    /** @param array<string, int> $receipts receipt id => device id */
    public function __construct(public readonly array $receipts) {}

    public function handle(ExpoPushSender $sender): void
    {
        $gone = collect($sender->receipts($this->receipts))->filter(fn (PushResult $r) => $r->status === 'expired')->keys();

        MobileDevice::query()->whereIn('id', $gone)->delete();
    }
}
