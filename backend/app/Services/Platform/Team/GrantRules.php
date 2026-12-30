<?php

namespace App\Services\Platform\Team;

use App\Models\PlatformAdmin;
use App\Models\PlatformRole;
use App\Support\PlatformPermissions;

/**
 * Nobody hands out, or takes over, more than they hold themselves. Without
 * this, the right to manage the team would be the right to everything.
 */
class GrantRules
{
    /** @return array<int, string>  ['*'] for the super-admin role */
    public function codes(PlatformRole $role): array
    {
        return $role->code === PlatformPermissions::SUPER_ADMIN ? ['*'] : $role->permissions->pluck('code')->all();
    }

    /** @param  array<int, string>  $codes */
    public function covers(PlatformAdmin $actor, array $codes): bool
    {
        $held = $actor->permissionCodes();

        return $held === ['*'] || array_diff($codes, $held) === [];
    }

    public function canEditAdmin(PlatformAdmin $actor, PlatformAdmin $target): bool
    {
        return $actor->is($target) || $this->covers($actor, $target->permissionCodes());
    }

    /** The super-admin role is fixed, and nobody rewrites a role they hold. */
    public function canEditRole(PlatformAdmin $actor, PlatformRole $role): bool
    {
        return $role->code !== PlatformPermissions::SUPER_ADMIN
            && ! $actor->roles->contains($role)
            && $this->covers($actor, $this->codes($role));
    }
}
