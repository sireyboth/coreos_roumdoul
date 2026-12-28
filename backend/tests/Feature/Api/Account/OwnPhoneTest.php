<?php

namespace Tests\Feature\Api\Account;

use App\Models\Branch;
use App\Models\Employee;
use App\Services\Company\CompanyProvisioner;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** Staff keep their own phone number up to date from their profile, without HR permission. */
class OwnPhoneTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    public function test_staff_change_their_own_phone_and_nobody_elses(): void
    {
        $this->seed(PermissionSeeder::class);
        $company = app(CompanyProvisioner::class)->provision('Phone Co', 'Boss', 'boss@phone.test', 'password123');
        $branch = Branch::query()->create(['company_id' => $company->id, 'name' => 'HQ']);

        $staff = $this->createUserWithRole($company, 'employee', ['name' => 'Dara Sok']);
        $own = Employee::query()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Dara Sok', 'user_id' => $staff->id, 'phone' => '012 111 111']);
        $colleague = Employee::query()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Vanna Ouk', 'phone' => '012 999 999']);

        // Another company's record for the same person is never touched.
        $other = app(CompanyProvisioner::class)->provision('Other Co', 'Other', 'boss@other.test', 'password123');
        $otherBranch = Branch::query()->create(['company_id' => $other->id, 'name' => 'HQ']);
        $elsewhere = Employee::query()->withoutGlobalScopes()->create(['company_id' => $other->id, 'branch_id' => $otherBranch->id, 'name' => 'Dara Sok', 'user_id' => $staff->id, 'phone' => '097 000 000']);

        $payload = ['name' => 'Dara Sok', 'email' => $staff->email];

        $this->actingAs($staff)->putJson('/api/v1/profile', [...$payload, 'phone' => ' 017 222 333 '])
            ->assertOk()->assertJsonPath('phone', '017 222 333');
        $this->assertSame('017 222 333', $own->fresh()->phone);
        $this->actingAs($staff)->getJson('/api/v1/profile/employee')->assertJsonPath('phone', '017 222 333');

        $this->assertSame('012 999 999', $colleague->fresh()->phone);
        $this->assertSame('097 000 000', Employee::query()->withoutGlobalScopes()->find($elsewhere->id)->phone);

        // Left out (older apps): unchanged. Empty: cleared. Too long: refused with the usual error shape.
        $this->actingAs($staff)->putJson('/api/profile', $payload)->assertOk();
        $this->assertSame('017 222 333', $own->fresh()->phone);
        $this->actingAs($staff)->putJson('/api/profile', [...$payload, 'phone' => ''])->assertOk();
        $this->assertNull($own->fresh()->phone);
        $this->actingAs($staff)->putJson('/api/profile', [...$payload, 'phone' => str_repeat('1', 31)])
            ->assertStatus(422)->assertJsonValidationErrors('phone')->assertJsonPath('code', 'validation_failed');
    }
}
