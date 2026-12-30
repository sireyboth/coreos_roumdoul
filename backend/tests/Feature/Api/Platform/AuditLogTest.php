<?php

namespace Tests\Feature\Api\Platform;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\PlatformAdmin;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuditLogTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_admin_searches_the_log_and_secrets_are_masked(): void
    {
        $company = Company::query()->create(['name' => 'Angkor Coffee', 'slug' => 'angkor']);
        $log = AuditLog::query()->create([
            'company_id' => $company->id,
            'event' => 'work_location.created',
            'subject_label' => 'Head office',
            'after_data' => ['name' => 'Head office', 'qr_token' => 'abc123', 'nested' => ['password' => 'x']],
        ]);
        $this->withToken(PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken);

        $this->getJson('/api/platform/audit-logs?company=angkor&event=head')
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.company.name', 'Angkor Coffee');
        $this->getJson('/api/platform/audit-logs?company=nobody')->assertJsonPath('total', 0);
        $this->getJson("/api/platform/audit-logs/{$log->id}")
            ->assertOk()
            ->assertJsonPath('after.name', 'Head office')
            ->assertJsonPath('after.qr_token', '••••')
            ->assertJsonPath('after.nested.password', '••••');
    }

    public function test_the_log_needs_the_permission(): void
    {
        $this->withToken(PlatformAdmin::factory()->withoutRoles()->create()->createToken('platform')->plainTextToken)
            ->getJson('/api/platform/audit-logs')
            ->assertForbidden();
    }
}
