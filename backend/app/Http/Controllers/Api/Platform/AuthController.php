<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\LoginRequest;
use App\Services\Platform\Auth\PlatformSignIn;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(private readonly PlatformSignIn $signIn) {}

    public function login(LoginRequest $request)
    {
        $data = $request->validated();

        ['token' => $token, 'admin' => $admin] = $this->signIn->attempt($data['email'], $data['password']);

        return response()->json(['token' => $token, 'admin' => $this->signIn->profile($admin)]);
    }

    public function me(Request $request)
    {
        return response()->json($this->signIn->profile($request->user()));
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
