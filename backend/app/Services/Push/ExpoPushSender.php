<?php

namespace App\Services\Push;

use App\Jobs\CheckExpoPushReceipts;
use App\Models\MobileDevice;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Push to the phone app, through Expo's push service. It hands each message to
 * Firebase (Android) or Apple (iPhone), so there is one integration, not two.
 *
 * Expo answers twice: a ticket straight away (it accepted the message), and
 * about 15 minutes later a receipt (Firebase / Apple took it, or the app is gone).
 */
class ExpoPushSender
{
    private const URL = 'https://exp.host/--/api/v2/push';

    /** Expo's limit for one request. */
    private const BATCH = 100;

    public function enabled(): bool
    {
        return (bool) config('services.expo_push.enabled');
    }

    /**
     * @param  Collection<int, MobileDevice>  $devices
     * @param  array<string, mixed>  $message  title, data, badge
     * @return array<int, PushResult> keyed by device id
     */
    public function send(Collection $devices, array $message): array
    {
        $results = [];
        $receipts = [];

        foreach ($devices->chunk(self::BATCH) as $chunk) {
            $chunk = $chunk->values();
            $tickets = $this->post('send', $chunk->map(fn (MobileDevice $device) => $message + [
                'to' => $device->push_token,
                'sound' => 'default',
                'priority' => 'high',
                // The Android channel the app creates (mobile/src/lib/push.ts).
                'channelId' => 'default',
                // An alert a day old is no longer worth waking a phone for.
                'ttl' => 86400,
            ])->all());

            foreach ($chunk as $i => $device) {
                $ticket = $tickets[$i] ?? null;
                $results[$device->id] = $this->result($ticket);
                if (($ticket['status'] ?? null) === 'ok' && isset($ticket['id'])) {
                    $receipts[$ticket['id']] = $device->id;
                }
            }
        }

        if ($receipts !== []) {
            CheckExpoPushReceipts::dispatch($receipts)->delay(now()->addMinutes(15));
        }

        return $results;
    }

    /**
     * @param  array<string, int>  $receipts  receipt id => device id
     * @return array<int, PushResult> keyed by device id; a receipt not ready yet is left out
     */
    public function receipts(array $receipts): array
    {
        $answers = $this->post('getReceipts', ['ids' => array_keys($receipts)]) ?? [];

        return collect($answers)
            ->filter(fn ($answer, $id) => isset($receipts[$id]))
            ->mapWithKeys(fn ($answer, $id) => [$receipts[$id] => $this->result($answer)])
            ->all();
    }

    /** @param array<string, mixed>|null $answer one ticket or receipt */
    private function result(?array $answer): PushResult
    {
        if (($answer['status'] ?? null) === 'ok') {
            return PushResult::sent();
        }

        $reason = $answer['details']['error'] ?? 'no_answer';
        if ($reason === 'DeviceNotRegistered') {
            return PushResult::expired($reason);
        }
        if ($answer !== null) {
            // E.g. InvalidCredentials: the Firebase or Apple key needs fixing. Never log the message or token.
            Log::warning('Phone push refused', ['reason' => $reason]);
        }

        return PushResult::failed($reason);
    }

    /**
     * @param  array<mixed>  $body
     * @return array<mixed>|null null when Expo couldn't be reached or refused the request
     */
    private function post(string $path, array $body): ?array
    {
        try {
            $response = Http::acceptJson()->timeout(10)
                ->when(config('services.expo_push.access_token'), fn (PendingRequest $http, string $token) => $http->withToken($token))
                ->post(self::URL."/{$path}", $body);
        } catch (ConnectionException) {
            return null;
        }

        if (! $response->successful()) {
            Log::warning('Expo push request failed', ['status' => $response->status(), 'code' => $response->json('errors.0.code')]);

            return null;
        }

        return $response->json('data');
    }
}
