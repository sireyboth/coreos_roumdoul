<?php

namespace Tests\Feature\Api\Platform;

use App\Models\Company;
use App\Models\PlatformAdmin;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CompanyTest extends TestCase
{
    use RefreshDatabase;

    private function signIn(PlatformAdmin $admin): static
    {
        return $this->withToken($admin->createToken('platform')->plainTextToken);
    }

    private function company(string $name, array $attributes = []): Company
    {
        return Company::query()->create($attributes + ['name' => $name, 'slug' => str($name)->slug(), 'status' => 'active']);
    }

    public function test_an_admin_sees_every_company_and_can_search_and_filter(): void
    {
        $this->company('Angkor Coffee');
        $this->company('Mekong Mart', ['status' => 'suspended']);

        $this->signIn(PlatformAdmin::factory()->create());

        $this->getJson('/api/platform/companies')->assertOk()->assertJsonPath('total', 2);
        $this->getJson('/api/platform/companies?search=angkor')
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.name', 'Angkor Coffee');
        $this->getJson('/api/platform/companies?status=suspended')
            ->assertJsonPath('data.0.name', 'Mekong Mart');
        // A wildcard typed by a person is plain text.
        $this->getJson('/api/platform/companies?search=%25')->assertJsonPath('total', 0);
    }

    public function test_an_admin_opens_one_company(): void
    {
        $company = $this->company('Angkor Coffee');

        $this->signIn(PlatformAdmin::factory()->create())
            ->getJson("/api/platform/companies/{$company->id}")
            ->assertOk()
            ->assertJsonPath('name', 'Angkor Coffee')
            ->assertJsonPath('employees_count', 0)
            ->assertJsonStructure(['modules', 'plan', 'subscription_status']);
    }

    public function test_an_unknown_status_or_company_answers_in_the_usual_error_shape(): void
    {
        $this->signIn(PlatformAdmin::factory()->create());

        $this->getJson('/api/platform/companies?status=deleted')
            ->assertUnprocessable()
            ->assertJsonStructure(['message', 'code', 'request_id', 'errors' => ['status']]);
        $this->getJson('/api/platform/companies/999999')
            ->assertNotFound()
            ->assertJsonStructure(['message', 'code', 'request_id']);
    }

    public function test_an_admin_without_the_permission_is_refused(): void
    {
        $this->signIn(PlatformAdmin::factory()->withoutRoles()->create())
            ->getJson('/api/platform/companies')
            ->assertForbidden();
    }
}
