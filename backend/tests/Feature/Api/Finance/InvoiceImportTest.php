<?php

namespace Tests\Feature\Api\Finance;

use App\Models\Invoice;
use App\Models\InvoicePayment;

class InvoiceImportTest extends FinanceTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs($this->admin);
    }

    /** An old invoice of $110. @return array<string, mixed> */
    private function old(array $changes = []): array
    {
        return $this->draft(['number' => 'OLD-77', 'issue_date' => '2026-11-01', 'due_date' => '2026-11-15', ...$changes]);
    }

    public function test_an_old_invoice_keeps_its_number_and_is_locked(): void
    {
        $id = $this->postJson('/api/finance/invoices/import', $this->old(['expected_total' => '110']))->assertCreated()->assertJsonPath('created', true)->json('id');

        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('number', 'OLD-77')->assertJsonPath('status', 'issued')
            ->assertJsonPath('issue_date', '2026-11-01')->assertJsonPath('balance', '110.00')->assertJsonPath('is_overdue', true);
        $this->deleteJson("/api/finance/invoices/{$id}")->assertUnprocessable();
        $this->getJson("/api/finance/invoices/{$id}/html")->assertOk();
    }

    public function test_what_was_paid_becomes_a_payment(): void
    {
        $paid = ['paid_on' => '2026-11-20', 'paid_method' => 'cash'];
        $this->postJson('/api/finance/invoices/import', $this->old(['paid_amount' => '110', ...$paid]))->assertCreated();
        $this->postJson('/api/finance/invoices/import', $this->old(['number' => 'OLD-78', 'paid_amount' => '10', ...$paid]))->assertCreated();

        $this->assertSame(['OLD-77' => 'paid', 'OLD-78' => 'partly_paid'], Invoice::query()->orderBy('number')->pluck('status', 'number')->all());
        $this->getJson('/api/finance/payments')->assertJsonPath('total', 2)->assertJsonPath('data.0.paid_on', '2026-11-20');
    }

    public function test_the_same_number_again_changes_nothing(): void
    {
        $this->postJson('/api/finance/invoices/import', $this->old())->assertCreated();
        $this->postJson('/api/finance/invoices/import', $this->old(['currency' => 'KHR']))->assertOk()->assertJsonPath('created', false)->assertJsonPath('id', null);
        $this->assertSame('USD', Invoice::query()->sole()->currency);

        // Another company's numbers are its own.
        [, $boss] = $this->financeCompany('Beta');
        $this->actingAs($boss)->postJson('/api/finance/invoices/import', $this->old())->assertJsonValidationErrorFor('customer_id');
        $own = $this->postJson('/api/finance/customers', ['kind' => 'company', 'name_en' => 'Own'])->json('id');
        $this->postJson('/api/finance/invoices/import', $this->old(['customer_id' => $own]))->assertCreated();
    }

    public function test_anything_wrong_leaves_nothing_behind(): void
    {
        foreach ([
            'expected_total' => ['expected_total' => '100'],
            'amount' => ['paid_amount' => '110.01', 'paid_on' => '2026-11-20', 'paid_method' => 'cash'],
            'paid_on' => ['paid_amount' => '5', 'paid_method' => 'cash'],
            'paid_method' => ['paid_amount' => '5', 'paid_on' => '2026-11-20'],
            'issue_date' => ['issue_date' => '2027-03-11', 'due_date' => '2027-03-12'],
            'number' => ['number' => ''],
        ] as $field => $changes) {
            $this->postJson('/api/finance/invoices/import', $this->old($changes))->assertJsonValidationErrorFor($field);
        }
        $this->assertSame(0, Invoice::query()->count() + InvoicePayment::query()->count());
    }

    public function test_new_invoices_carry_on_after_imported_numbers(): void
    {
        foreach (['INV-2027-0040', 'INV-2027-0012', 'INV-2026-0900', 'OTHER-9999'] as $number) {
            $date = str_contains($number, '2026') ? '2026-05-01' : '2027-01-05';
            $this->postJson('/api/finance/invoices/import', $this->old(['number' => $number, 'issue_date' => $date, 'due_date' => $date]))->assertCreated();
        }
        $this->getJson('/api/finance/options')->assertJsonPath('next_number', 'INV-2027-0041');
        $this->assertSame('INV-2027-0041', $this->issued()['number']);
    }

    public function test_it_needs_the_rights_to_write_issue_and_record_payments(): void
    {
        $branch = $this->branch('North');
        $paid = $this->old(['paid_amount' => '5', 'paid_on' => '2026-11-20', 'paid_method' => 'cash']);
        foreach (['invoices.manage', 'invoices.issue'] as $alone) {
            $this->actingAs($this->userWith([$alone]))->postJson('/api/finance/invoices/import', $this->old())->assertForbidden();
        }
        $this->actingAs($this->userWith(['invoices.manage', 'invoices.issue']))->postJson('/api/finance/invoices/import', $paid)->assertForbidden();
        $this->postJson('/api/finance/invoices/import', $this->old())->assertCreated();

        $this->actingAs($this->userWith(['invoices.manage', 'invoices.issue'], [$branch]));
        $this->postJson('/api/finance/invoices/import', $this->old(['number' => 'B-1']))->assertJsonValidationErrorFor('branch_id');
        $this->postJson('/api/finance/invoices/import', $this->old(['number' => 'B-1', 'branch_id' => $branch->id]))->assertCreated();
        $this->postJson('/api/finance/invoices/import', $this->old(['branch_id' => $branch->id]))->assertJsonPath('created', false);
    }
}
