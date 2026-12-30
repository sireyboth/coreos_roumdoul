<?php

namespace App\Services\Platform\Team;

use App\Models\PlatformAdmin;
use App\Models\PlatformPermission;
use App\Models\PlatformRole;
use App\Services\AuditLogger;
use App\Support\PlatformPermissions;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Named sets of platform permissions. */
class TeamRoles
{
    public function __construct(private readonly GrantRules $rules) {}

    /** @return array<int, array<string, mixed>> */
    public function all(PlatformAdmin $actor): array
    {
        return PlatformRole::query()->with('permissions')->orderBy('id')->get()
            ->map(fn (PlatformRole $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'description' => $role->description,
                'permissions' => $this->rules->codes($role),
                'can_edit' => $this->rules->canEditRole($actor, $role),
                'can_assign' => $this->rules->covers($actor, $this->rules->codes($role)),
            ])
            ->all();
    }

    /** @return array<int, string>  what this person may put in a role */
    public function grantable(PlatformAdmin $actor): array
    {
        return array_values(array_filter(PlatformPermissions::all(), fn (string $code) => $actor->hasPermission($code)));
    }

    /** @param  array{name: string, description?: ?string, permissions: array<int, string>}  $data */
    public function save(PlatformAdmin $actor, PlatformRole $role, array $data): void
    {
        $isNew = ! $role->exists;

        if (! $isNew && ! $this->rules->canEditRole($actor, $role)) {
            throw new AuthorizationException(__('This role can\'t be changed by you.'));
        }
        if (! $this->rules->covers($actor, $data['permissions'])) {
            throw ValidationException::withMessages(['permissions' => [__('You can\'t give a role with more access than yours.')]]);
        }

        DB::transaction(function () use ($role, $data, $isNew) {
            $before = $isNew ? [] : ['permissions' => $this->rules->codes($role)];

            $role->fill(['name' => $data['name'], 'description' => $data['description'] ?? null]);
            if ($isNew) {
                $role->code = Str::slug($data['name']).'-'.Str::lower(Str::random(4));
            }
            $role->save();

            $role->permissions()->sync(collect($data['permissions'])
                ->map(fn (string $code) => PlatformPermission::query()->firstOrCreate(['code' => $code], ['name' => $code])->id));

            AuditLogger::record($isNew ? 'platform_role.created' : 'platform_role.updated', $role, [
                'name' => $role->name, 'permissions' => $data['permissions'],
            ], beforeData: $before);
        });
    }
}
