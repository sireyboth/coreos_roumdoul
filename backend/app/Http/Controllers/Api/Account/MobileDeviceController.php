<?php

namespace App\Http\Controllers\Api\Account;

use App\Http\Controllers\Controller;
use App\Models\MobileDevice;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The phone app turns push on for itself after sign-in. A phone belongs to
 * whoever signed in on it last, so alerts never reach the previous person.
 * Nothing to call on sign-out: the row ends with the sign-in it came from.
 */
class MobileDeviceController extends Controller
{
    public function store(Request $request): Response
    {
        $data = $request->validate([
            'push_token' => ['required', 'string', 'max:255', 'regex:/^Expo(nent)?PushToken\[[\w-]+\]$/'],
            'platform' => ['required', 'in:ios,android'],
        ]);

        MobileDevice::query()->updateOrCreate(['push_token' => $data['push_token']], [
            'user_id' => $request->user()->id,
            'personal_access_token_id' => $request->user()->currentAccessToken()->getKey(),
            'platform' => $data['platform'],
        ]);

        return response()->noContent();
    }
}
