<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SaveTeamMemberRequest;
use App\Http\Requests\Platform\SaveTeamRoleRequest;
use App\Models\PlatformAdmin;
use App\Models\PlatformRole;
use App\Services\Platform\Team\TeamMembers;
use App\Services\Platform\Team\TeamRoles;
use Illuminate\Http\Request;

class TeamController extends Controller
{
    public function __construct(private readonly TeamMembers $members, private readonly TeamRoles $roles) {}

    public function index(Request $request)
    {
        return $this->team($request->user());
    }

    public function storeMember(SaveTeamMemberRequest $request)
    {
        $this->members->save($request->user(), new PlatformAdmin, $request->validated());

        return $this->team($request->user(), 201);
    }

    public function updateMember(SaveTeamMemberRequest $request, PlatformAdmin $member)
    {
        $this->members->save($request->user(), $member, $request->validated());

        return $this->team($request->user());
    }

    public function storeRole(SaveTeamRoleRequest $request)
    {
        $this->roles->save($request->user(), new PlatformRole, $request->validated());

        return $this->team($request->user(), 201);
    }

    public function updateRole(SaveTeamRoleRequest $request, PlatformRole $role)
    {
        $this->roles->save($request->user(), $role, $request->validated());

        return $this->team($request->user());
    }

    /** The whole screen's data, so one save refreshes all of it. */
    private function team(PlatformAdmin $actor, int $status = 200)
    {
        return response()->json([
            'members' => $this->members->all($actor),
            'roles' => $this->roles->all($actor),
            'grantable' => $this->roles->grantable($actor),
        ], $status);
    }
}
