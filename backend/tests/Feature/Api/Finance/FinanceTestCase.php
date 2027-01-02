<?php

namespace Tests\Feature\Api\Finance;

use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyModuleEntitlement;
use App\Models\CompanyPermission;
use App\Models\CompanyRole;
use App\Models\Customer;
use App\Models\MembershipBranchAccess;
use App\Models\Module;
use App\Models\User;
use App\Services\Company\CompanyProvisioner;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** A company with Finance switched on, its admin and one customer. */
abstract class FinanceTestCase extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    protected Company $company;

    protected User $admin;

    protected Customer $customer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([PermissionSeeder::class, ModuleSeeder::class]);
        Carbon::setTestNow('2027-03-10 03:00:00');

        [$this->company, $this->admin] = $this->financeCompany('Acme');
        $this->customer = Customer::query()->create(['company_id' => $this->company->id, 'kind' => 'company', 'name_en' => 'Sokha Trading', 'name_km' => 'សុខា']);
    }

    /** @return array{0: Company, 1: User} */
    protected function financeCompany(string $name): array
    {
        $company = app(CompanyProvisioner::class)->provision($name, 'Boss', strtolower($name).'@acme.test', 'password123');
        CompanyModuleEntitlement::query()->create(['company_id' => $company->id, 'module_id' => Module::query()->where('code', 'finance')->value('id'), 'is_enabled' => true]);

        return [$company, $company->users()->first()];
    }

    /** A user of the company with exactly these permissions, optionally limited to some branches. */
    protected function userWith(array $permissions, array $branches = []): User
    {
        $code = 'role-'.CompanyRole::query()->withoutGlobalScopes()->count();
        $role = CompanyRole::query()->create(['company_id' => $this->company->id, 'name' => $code, 'code' => $code]);
        $role->permissions()->attach(CompanyPermission::query()->whereIn('code', $permissions)->pluck('id'));
        $user = $this->createUserWithRole($this->company, $code);
        foreach ($branches as $branch) {
            MembershipBranchAccess::query()->create(['company_membership_id' => $user->membership->id, 'branch_id' => $branch->id, 'created_at' => now()]);
        }

        return $user->fresh();
    }

    protected function branch(string $name): Branch
    {
        return Branch::query()->create(['company_id' => $this->company->id, 'name' => $name]);
    }

    /** @return array<string, mixed> */
    protected function draft(array $changes = []): array
    {
        return [
            'customer_id' => $this->customer->id, 'type' => 'vat', 'currency' => 'USD', 'issue_date' => '2027-03-10', 'due_date' => '2027-03-24',
            'exchange_rate' => '4100', 'exchange_rate_date' => '2027-03-10', 'vat_rate' => '10', 'prices_include_vat' => false,
            'discount_type' => 'percent', 'discount_value' => '0',
            'items' => [['description' => 'Chair', 'description_km' => 'កៅអី', 'quantity' => '1', 'unit' => 'pcs', 'unit_price' => '100', 'discount_type' => 'percent', 'discount_value' => '0', 'taxable' => true]],
            ...$changes,
        ];
    }

    /** An issued invoice of $110, unless changed. @return array<string, mixed> */
    protected function issued(array $changes = []): array
    {
        $id = $this->actingAs($this->admin)->postJson('/api/finance/invoices', $this->draft($changes))->assertCreated()->json('id');

        return $this->postJson("/api/finance/invoices/{$id}/issue")->assertOk()->json();
    }

    /** @return array<string, mixed> */
    protected function payment(array $changes = []): array
    {
        return ['paid_on' => '2027-03-10', 'method' => 'cash', 'currency' => 'USD', 'amount' => '50', ...$changes];
    }
}
