<?php

namespace Tests\Feature\Api\Platform;

use App\Models\PlatformAdmin;
use App\Models\PlatformPermission;
use App\Models\PlatformRole;
use App\Support\PlatformPermissions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TeamTest extends TestCase
{
    use RefreshDatabase;

    private function signIn(PlatformAdmin $admin): void
    {
        $this->app['auth']->forgetGuards();
        $this->withToken($admin->createToken('platform')->plainTextToken);
    }

    private function role(string $name, array $codes): PlatformRole
    {
        $role = PlatformRole::query()->create(['code' => $name, 'name' => $name]);
        $role->permissions()->sync(PlatformPermission::query()->whereIn('code', $codes)->pluck('id'));

        return $role;
    }

    private function member(PlatformRole $role): PlatformAdmin
    {
        $admin = PlatformAdmin::factory()->withoutRoles()->create();
        $admin->roles()->attach($role);

        return $admin;
    }

    private function payload(PlatformAdmin $admin, array $changes = []): array
    {
        return $changes + [
            'name' => $admin->name,
            'email' => $admin->email,
            'status' => $admin->status,
            'role_ids' => $admin->roles()->pluck('platform_roles.id')->all(),
        ];
    }

    private function superRole(): int
    {
        return PlatformRole::query()->where('code', PlatformPermissions::SUPER_ADMIN)->value('id');
    }

    public function test_a_super_admin_creates_a_role_and_a_member_who_can_sign_in(): void
    {
        $this->signIn(PlatformAdmin::factory()->create());

        $this->postJson('/api/platform/team/roles', ['name' => 'Support', 'permissions' => ['companies.view']])->assertCreated();
        $role = PlatformRole::query()->where('name', 'Support')->value('id');

        $this->postJson('/api/platform/team/members', [
            'name' => 'Sok', 'email' => 'sok@example.com', 'status' => 'active', 'role_ids' => [$role], 'password' => 'short',
        ])->assertJsonValidationErrors('password');
        $this->postJson('/api/platform/team/members', [
            'name' => 'Sok', 'email' => 'sok@example.com', 'status' => 'active', 'role_ids' => [$role], 'password' => 'a-long-password',
        ])->assertCreated();

        $this->postJson('/api/platform/auth/login', ['email' => 'sok@example.com', 'password' => 'a-long-password'])
            ->assertOk()
            ->assertJsonPath('admin.permissions', ['companies.view']);
    }

    public function test_disabling_or_resetting_a_password_signs_the_person_out(): void
    {
        $other = PlatformAdmin::factory()->create();
        $other->createToken('platform');
        $this->signIn(PlatformAdmin::factory()->create());

        $this->putJson("/api/platform/team/members/{$other->id}", $this->payload($other, ['password' => 'a-long-password']))->assertOk();
        $this->assertSame(0, $other->tokens()->count());
        $this->assertTrue(Hash::check('a-long-password', $other->refresh()->password));
    }

    public function test_nobody_changes_their_own_access(): void
    {
        $admin = PlatformAdmin::factory()->create();
        $this->signIn($admin);
        $url = "/api/platform/team/members/{$admin->id}";

        $this->putJson($url, $this->payload($admin, ['status' => 'disabled']))->assertJsonValidationErrors('role_ids');
        $this->putJson($url, $this->payload($admin, ['role_ids' => []]))->assertJsonValidationErrors('role_ids');
        $this->putJson($url, $this->payload($admin, ['password' => 'a-long-password']))->assertJsonValidationErrors('current_password');
        $this->putJson($url, $this->payload($admin, ['password' => 'a-long-password', 'current_password' => 'password']))->assertOk();
        // The sign-in being used survives the change.
        $this->getJson('/api/platform/team')->assertOk();
    }

    public function test_managing_the_team_does_not_give_more_than_you_hold(): void
    {
        $manager = $this->role('manager', ['team.view', 'team.manage', 'companies.view']);
        $bigger = $this->role('bigger', ['plans.manage']);
        $actor = $this->member($manager);
        $boss = PlatformAdmin::factory()->create();
        $peer = $this->member($this->role('viewer', ['companies.view']));
        $this->signIn($actor);

        // Can't promote a colleague, create a super-admin or touch one.
        foreach ([$this->superRole(), $bigger->id] as $roleId) {
            $this->putJson("/api/platform/team/members/{$peer->id}", $this->payload($peer, ['role_ids' => [$roleId]]))
                ->assertJsonValidationErrors('role_ids');
        }
        $this->putJson("/api/platform/team/members/{$boss->id}", $this->payload($boss, ['password' => 'a-long-password']))->assertForbidden();

        // Can't write more into a role, or rewrite their own or a bigger one.
        $this->postJson('/api/platform/team/roles', ['name' => 'Sneaky', 'permissions' => ['plans.manage']])
            ->assertJsonValidationErrors('permissions');
        foreach ([$manager->id, $bigger->id, $this->superRole()] as $roleId) {
            $this->putJson("/api/platform/team/roles/{$roleId}", ['name' => 'x', 'permissions' => []])->assertForbidden();
        }
    }

    public function test_viewing_the_team_does_not_allow_changing_it(): void
    {
        $this->signIn($this->member($this->role('watcher', ['team.view'])));

        $this->getJson('/api/platform/team')->assertOk();
        $this->postJson('/api/platform/team/roles', ['name' => 'x', 'permissions' => []])->assertForbidden();
    }
}
