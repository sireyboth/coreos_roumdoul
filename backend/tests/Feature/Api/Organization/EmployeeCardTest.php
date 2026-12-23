<?php

namespace Tests\Feature\Api\Organization;

use App\Models\Branch;
use App\Models\CompanyModuleEntitlement;
use App\Models\Employee;
use App\Models\Module;
use App\Services\Company\CompanyProvisioner;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** ID cards: HR prints anyone's; staff only their own. */
class EmployeeCardTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    public function test_staff_can_only_open_their_own_card_but_hr_can_open_anyones(): void
    {
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);

        $company = app(CompanyProvisioner::class)->provision('Card Co', 'Boss', 'boss@card.test', 'password123');
        CompanyModuleEntitlement::query()->create([
            'company_id' => $company->id,
            'module_id' => Module::query()->where('code', 'id_cards')->value('id'),
            'is_enabled' => true,
        ]);
        $branch = Branch::query()->create(['company_id' => $company->id, 'name' => 'HQ']);

        $staff = $this->createUserWithRole($company, 'employee');
        $own = Employee::query()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Dara', 'user_id' => $staff->id]);
        $colleague = Employee::query()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Sok']);

        $this->actingAs($staff)->get("/api/employees/{$own->id}/card")->assertOk();
        $this->actingAs($staff)->getJson("/api/employees/{$colleague->id}/card")->assertForbidden();

        // The on-screen version: the same card as HTML, images inlined (no file paths leak).
        $html = $this->actingAs($staff)->get("/api/employees/{$own->id}/card/preview")->assertOk()->getContent();
        $this->assertStringContainsString('DARA', strtoupper((string) $html));
        $this->assertStringContainsString('data:image/png;base64,', (string) $html);
        $this->assertStringNotContainsString(public_path(), (string) $html);
        $this->actingAs($staff)->getJson("/api/employees/{$colleague->id}/card/preview")->assertForbidden();

        $this->app['auth']->forgetGuards();
        $admin = $company->users()->first();
        $this->actingAs($admin)->get("/api/v1/employees/{$colleague->id}/card")->assertOk();
        $this->actingAs($admin)->get("/api/v1/employees/{$colleague->id}/card/preview")->assertOk();
    }

    /** The phone app draws the card itself from this data. */
    public function test_card_data_is_the_same_card_and_only_your_own(): void
    {
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);

        $company = app(CompanyProvisioner::class)->provision('Card Co', 'Boss', 'boss@card.test', 'password123');
        $company->update(['phone' => '023 999 888']);
        $entitlement = CompanyModuleEntitlement::query()->create([
            'company_id' => $company->id,
            'module_id' => Module::query()->where('code', 'id_cards')->value('id'),
            'is_enabled' => true,
        ]);
        $branch = Branch::query()->create(['company_id' => $company->id, 'name' => 'HQ']);

        $staff = $this->createUserWithRole($company, 'employee');
        $own = Employee::query()->create([
            'company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Dara', 'user_id' => $staff->id,
            'employee_code' => 'E-001', 'hire_date' => '2025-01-06', 'email' => 'dara@card.test', 'base_salary' => 500, 'salary_currency' => 'USD',
        ]);
        $colleague = Employee::query()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'name' => 'Sok']);

        $other = app(CompanyProvisioner::class)->provision('Other Co', 'Boss', 'boss@other.test', 'password123');
        $stranger = Employee::query()->withoutGlobalScopes()->create(['company_id' => $other->id, 'name' => 'Stranger']);

        $response = $this->actingAs($staff)->getJson("/api/v1/employees/{$own->id}/card/data")->assertOk()
            ->assertJsonPath('company', 'Card Co')
            ->assertJsonPath('name', 'Dara')
            ->assertJsonPath('employee_code', 'E-001')
            ->assertJsonPath('hire_date', '2025-01-06')
            // No phone of their own: the company's stands in, as on the printed card.
            ->assertJsonPath('contacts', ['023 999 888', 'dara@card.test'])
            ->assertJsonMissingPath('base_salary');

        // A square grid of 1s and 0s, starting with a QR's solid corner.
        $qr = $response->json('qr');
        $this->assertMatchesRegularExpression('/^1111111[01]+$/', $qr[0]);
        foreach ($qr as $row) {
            $this->assertSame(count($qr), strlen($row));
        }

        $this->getJson("/api/v1/employees/{$colleague->id}/card/data")->assertForbidden();
        $this->getJson("/api/v1/employees/{$stranger->id}/card/data")->assertNotFound();

        $entitlement->update(['is_enabled' => false]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($staff->fresh())->getJson("/api/v1/employees/{$own->id}/card/data")->assertForbidden();
    }
}
