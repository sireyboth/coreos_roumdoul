<?php

namespace App\Services\Platform\Auth;

use App\Models\PlatformAdmin;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/** Sign-in for the admin/ app. Company sign-in shares none of this. */
class PlatformSignIn
{
    /** Shorter than a company sign-in: these accounts reach every company. */
    public const TOKEN_HOURS = 12;

    /** Checked when no such admin exists, so a wrong email takes as long as a wrong password. */
    private const DUMMY_HASH = '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

    /**
     * @return array{token: string, admin: PlatformAdmin}
     */
    public function attempt(string $email, string $password): array
    {
        $admin = PlatformAdmin::query()->where('email', $email)->first();
        $matches = Hash::check($password, $admin->password ?? self::DUMMY_HASH);

        if (! $admin || ! $matches || $admin->status !== 'active') {
            throw ValidationException::withMessages(['email' => [__('These credentials do not match our records.')]]);
        }

        $admin->forceFill(['last_login_at' => now()])->save();
        $token = $admin->createToken('platform', ['*'], now()->addHours(self::TOKEN_HOURS));

        return ['token' => $token->plainTextToken, 'admin' => $admin];
    }

    /**
     * What the admin app needs to know about the signed-in person.
     * "*" in permissions means super-admin: everything.
     *
     * @return array{id: int, name: string, email: string, permissions: array<int, string>}
     */
    public function profile(PlatformAdmin $admin): array
    {
        return [
            'id' => $admin->id,
            'name' => $admin->name,
            'email' => $admin->email,
            'permissions' => $admin->permissionCodes(),
        ];
    }
}
