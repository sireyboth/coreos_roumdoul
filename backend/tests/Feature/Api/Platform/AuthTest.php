<?php

namespace Tests\Feature\Api\Platform;

use App\Models\PlatformAdmin;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_admin_signs_in_and_sees_their_profile(): void
    {
        $admin = PlatformAdmin::factory()->create();

        $token = $this->postJson('/api/platform/auth/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('admin.permissions', ['*'])
            ->json('token');

        $this->withToken($token)->getJson('/api/platform/auth/me')
            ->assertOk()
            ->assertJsonPath('email', $admin->email);
    }

    public function test_a_wrong_password_or_disabled_admin_cannot_sign_in(): void
    {
        $admin = PlatformAdmin::factory()->create();
        $disabled = PlatformAdmin::factory()->create(['status' => 'disabled']);

        $this->postJson('/api/platform/auth/login', ['email' => $admin->email, 'password' => 'wrong'])
            ->assertUnprocessable();
        $this->postJson('/api/platform/auth/login', ['email' => $disabled->email, 'password' => 'password'])
            ->assertUnprocessable();
    }

    public function test_disabling_an_admin_cuts_off_a_token_they_already_have(): void
    {
        $admin = PlatformAdmin::factory()->create();
        $token = $admin->createToken('platform')->plainTextToken;
        $admin->update(['status' => 'disabled']);

        $this->withToken($token)->getJson('/api/platform/auth/me')->assertUnauthorized();
    }

    public function test_a_company_token_does_not_open_platform_routes(): void
    {
        $token = User::factory()->create()->createToken('api')->plainTextToken;

        $this->withToken($token)->getJson('/api/platform/auth/me')->assertUnauthorized();
        $this->withToken($token)->getJson('/api/platform/companies')->assertUnauthorized();
    }

    public function test_a_platform_token_does_not_open_company_routes(): void
    {
        $token = PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken;

        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
        $this->withToken($token)->getJson('/api/employees')->assertUnauthorized();
    }

    public function test_signing_out_ends_the_token(): void
    {
        $admin = PlatformAdmin::factory()->create();
        $token = $admin->createToken('platform')->plainTextToken;

        $this->withToken($token)->postJson('/api/platform/auth/logout')->assertNoContent();

        $this->assertSame(0, $admin->tokens()->count());
    }
}
