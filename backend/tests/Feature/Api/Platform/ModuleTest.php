<?php

namespace Tests\Feature\Api\Platform;

use App\Models\Module;
use App\Models\PlatformAdmin;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ModuleTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_module_is_added_and_changed_but_keeps_its_code(): void
    {
        $this->withToken(PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken);

        $this->postJson('/api/platform/modules', ['name' => 'Point of sale', 'code' => 'pos_test', 'status' => 'active'])->assertCreated();
        $module = Module::query()->where('code', 'pos_test')->sole();

        $this->postJson('/api/platform/modules', ['name' => 'Again', 'code' => 'pos_test', 'status' => 'active'])->assertJsonValidationErrors('code');
        $this->postJson('/api/platform/modules', ['name' => 'Bad', 'code' => 'Has Space', 'status' => 'active'])->assertJsonValidationErrors('code');
        $this->putJson("/api/platform/modules/{$module->id}", ['name' => 'POS', 'code' => 'other', 'status' => 'inactive'])->assertJsonValidationErrors('code');
        $this->putJson("/api/platform/modules/{$module->id}", ['name' => 'POS', 'status' => 'inactive'])->assertOk();

        $this->assertSame(['POS', 'pos_test', 'inactive'], array_values($module->refresh()->only('name', 'code', 'status')));
        $this->assertDatabaseHas('audit_logs', ['event' => 'module.updated', 'company_id' => null]);
    }

    public function test_it_needs_the_permission(): void
    {
        $this->withToken(PlatformAdmin::factory()->withoutRoles()->create()->createToken('platform')->plainTextToken);

        $this->getJson('/api/platform/modules')->assertForbidden();
        $this->postJson('/api/platform/modules', [])->assertForbidden();
    }
}
