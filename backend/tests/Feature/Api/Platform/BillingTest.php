<?php

namespace Tests\Feature\Api\Platform;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\PlatformAdmin;
use App\Models\PlatformInvoice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BillingTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    protected function setUp(): void
    {
        parent::setUp();
        $this->company = Company::query()->create(['name' => 'Angkor Coffee', 'slug' => 'angkor', 'status' => 'active']);
    }

    private function signIn(): void
    {
        $this->withToken(PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken);
    }

    /** @param  array<string, mixed>  $overrides */
    private function issue(array $overrides = []): int
    {
        $this->postJson('/api/platform/billing/invoices', $overrides + [
            'company_id' => $this->company->id, 'amount' => '49.90', 'due_on' => '2020-01-31', 'note' => 'private note',
        ])->assertCreated();

        return (int) PlatformInvoice::query()->max('id');
    }

    public function test_an_invoice_is_issued_to_the_cent_and_paid_once(): void
    {
        $this->signIn();
        $id = $this->issue();

        $this->getJson('/api/platform/billing/invoices')->assertOk()
            ->assertJsonPath('invoices.data.0.number', sprintf('INV-%06d', $id))
            ->assertJsonPath('invoices.data.0.amount', '49.90')
            ->assertJsonPath('invoices.data.0.overdue', true)
            ->assertJsonPath('totals.open', '49.90')
            ->assertJsonPath('totals.overdue', '49.90');

        $this->postJson("/api/platform/billing/invoices/{$id}/pay", ['paid_on' => '2020-02-01', 'payment_method' => 'ABA'])->assertNoContent();
        $this->postJson("/api/platform/billing/invoices/{$id}/pay", ['paid_on' => '2020-02-01'])->assertJsonValidationErrors('status');
        $this->postJson("/api/platform/billing/invoices/{$id}/void", ['reason' => 'x'])->assertJsonValidationErrors('status');

        $this->getJson('/api/platform/billing/invoices?status=paid')->assertJsonPath('invoices.total', 1)->assertJsonPath('totals.open', '0.00');
    }

    public function test_a_void_invoice_is_kept_and_no_longer_owed(): void
    {
        $this->signIn();
        $id = $this->issue();

        $this->postJson("/api/platform/billing/invoices/{$id}/void", [])->assertJsonValidationErrors('reason');
        $this->postJson("/api/platform/billing/invoices/{$id}/void", ['reason' => 'Wrong amount'])->assertNoContent();

        $this->getJson('/api/platform/billing/invoices')->assertJsonPath('invoices.data.0.status', 'void')->assertJsonPath('totals.open', '0.00');
    }

    public function test_the_company_never_sees_it_in_its_own_log(): void
    {
        $this->signIn();
        $this->issue();

        $log = AuditLog::query()->where('event', 'platform_invoice.issued')->sole();
        $this->assertNull($log->company_id);
        $this->assertStringNotContainsString('private note', (string) json_encode($log->after_data));
    }

    public function test_bad_values_are_refused(): void
    {
        $this->signIn();

        foreach (['0', '-1', '1.005', 'ten'] as $amount) {
            $this->postJson('/api/platform/billing/invoices', ['company_id' => $this->company->id, 'amount' => $amount, 'due_on' => '2026-01-01'])
                ->assertJsonValidationErrors('amount');
        }

        $this->postJson('/api/platform/billing/invoices', ['company_id' => 999999, 'amount' => '1', 'due_on' => '2026-01-01', 'period_start' => '2026-02-01', 'period_end' => '2026-01-01'])
            ->assertJsonValidationErrors(['company_id', 'period_end']);
    }

    public function test_it_needs_the_permission(): void
    {
        $this->withToken(PlatformAdmin::factory()->withoutRoles()->create()->createToken('platform')->plainTextToken);

        $this->getJson('/api/platform/billing/invoices')->assertForbidden();
        $this->getJson('/api/platform/billing/companies')->assertForbidden();
        $this->postJson('/api/platform/billing/invoices', [])->assertForbidden();
    }
}
