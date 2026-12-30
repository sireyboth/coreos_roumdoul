<?php

namespace App\Services\Platform\Team;

use App\Models\PlatformAdmin;
use App\Models\PlatformRole;
use App\Services\AuditLogger;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/** The people who can sign in to the platform. They are never deleted, only disabled. */
class TeamMembers
{
    public const STATUSES = ['active', 'disabled'];

    public function __construct(private readonly GrantRules $rules) {}

    /** @return array<int, array<string, mixed>> */
    public function all(PlatformAdmin $actor): array
    {
        return PlatformAdmin::query()->with('roles')->orderBy('name')->get()
            ->map(fn (PlatformAdmin $admin) => [
                'id' => $admin->id,
                'name' => $admin->name,
                'email' => $admin->email,
                'status' => $admin->status,
                'role_ids' => $admin->roles->pluck('id')->all(),
                'last_login_at' => $admin->getAttribute('last_login_at')?->toIso8601String(),
                'is_you' => $actor->is($admin),
                'can_edit' => $this->rules->canEditAdmin($actor, $admin),
            ])
            ->all();
    }

    /** @param  array<string, mixed>  $data  validated by SaveTeamMemberRequest */
    public function save(PlatformAdmin $actor, PlatformAdmin $admin, array $data): void
    {
        $isNew = ! $admin->exists;
        $isSelf = ! $isNew && $actor->is($admin);

        if (! $isNew && ! $this->rules->canEditAdmin($actor, $admin)) {
            throw new AuthorizationException(__('This person has more access than you.'));
        }

        $roleIds = array_map('intval', $data['role_ids']);
        sort($roleIds);
        $held = $isNew ? [] : $admin->roles->pluck('id')->sort()->values()->all();

        if ($isSelf) {
            // Changing your own access is how people lock everyone out.
            if ($roleIds !== $held || $data['status'] !== $admin->status) {
                throw ValidationException::withMessages(['role_ids' => [__('You can\'t change your own roles or status.')]]);
            }
            if (! empty($data['password']) && ! Hash::check((string) ($data['current_password'] ?? ''), $admin->password)) {
                throw ValidationException::withMessages(['current_password' => [__('Your current password is wrong.')]]);
            }
        }

        foreach (PlatformRole::query()->with('permissions')->findMany(array_diff($roleIds, $held)) as $role) {
            if (! $this->rules->covers($actor, $this->rules->codes($role))) {
                throw ValidationException::withMessages(['role_ids' => [__('You can\'t give a role with more access than yours.')]]);
            }
        }

        DB::transaction(function () use ($actor, $admin, $data, $roleIds, $held, $isNew) {
            $admin->fill(['name' => $data['name'], 'email' => $data['email'], 'status' => $data['status']]);
            $passwordChanged = ! empty($data['password']);
            if ($passwordChanged) {
                $admin->password = $data['password'];
            }
            $admin->save();
            $admin->roles()->sync($roleIds);

            // A new password or a disabled account signs out every other device.
            if (! $isNew && ($passwordChanged || $admin->status !== 'active')) {
                // Your own: all but the sign-in making this change.
                $admin->tokens()
                    ->when($actor->is($admin), fn ($query) => $query->whereKeyNot($actor->currentAccessToken()->getKey()))
                    ->delete();
            }

            AuditLogger::record($isNew ? 'platform_admin.created' : 'platform_admin.updated', $admin, [
                'name' => $admin->name,
                'email' => $admin->email,
                'status' => $admin->status,
                'role_ids' => $roleIds,
                'password_changed' => $passwordChanged ? 'yes' : 'no',
            ], beforeData: $isNew ? [] : ['role_ids' => $held]);
        });
    }
}
