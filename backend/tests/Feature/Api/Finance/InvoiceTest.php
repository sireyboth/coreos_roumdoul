<?php

namespace Tests\Feature\Api\Finance;

use App\Models\AuditLog;
use App\Models\Invoice;
use App\Models\InvoiceTemplate;
use LogicException;

class InvoiceTest extends FinanceTestCase
{
    public function test_a_draft_has_no_number_and_the_server_works_out_the_total(): void
    {
        $invoice = $this->actingAs($this->admin)->postJson('/api/finance/invoices', [...$this->draft(), 'total' => '1'])->assertCreated()
            ->assertJsonPath('number', null)->assertJsonPath('status', 'draft')->assertJsonPath('total', '110.00')->assertJsonPath('total_khr', '451000.00')->json();

        $this->putJson("/api/finance/invoices/{$invoice['id']}", $this->draft(['type' => 'commercial']))->assertOk()->assertJsonPath('total', '100.00')->assertJsonCount(1, 'items');
        $this->deleteJson("/api/finance/invoices/{$invoice['id']}")->assertNoContent();
        $this->assertDatabaseEmpty('invoices');
        $this->assertDatabaseEmpty('invoice_items');
    }

    public function test_sending_the_same_new_invoice_twice_makes_one(): void
    {
        $this->actingAs($this->admin);
        $first = $this->postJson('/api/finance/invoices', $this->draft(['client_key' => 'abc']))->json('id');
        $this->postJson('/api/finance/invoices', $this->draft(['client_key' => 'abc']))->assertJsonPath('id', $first);
        $this->assertDatabaseCount('invoices', 1);
    }

    public function test_numbers_follow_each_other_restart_each_year_and_are_never_used_again(): void
    {
        $first = $this->issued();
        $this->assertSame('INV-2027-0001', $first['number']);
        $this->postJson("/api/finance/invoices/{$first['id']}/cancel", ['reason' => 'Wrong customer'])->assertOk()->assertJsonPath('status', 'cancelled')->assertJsonPath('balance', '0.00');

        $this->assertSame('INV-2027-0002', $this->issued()['number']);
        $this->assertSame('INV-2028-0001', $this->issued(['issue_date' => '2028-01-03', 'due_date' => '2028-01-03'])['number']);
        $this->assertSame('INV-2027-0003', $this->issued()['number']);
    }

    public function test_numbering_settings_apply_and_the_next_number_only_goes_up(): void
    {
        $settings = ['name_en' => 'Acme', 'default_currency' => 'USD', 'vat_rate' => 10, 'due_days' => 7, 'number_prefix' => 'AC', 'number_padding' => 3, 'number_yearly' => false];
        $this->actingAs($this->admin)->putJson('/api/finance/settings', [...$settings, 'next_number' => 25])->assertOk()->assertJsonPath('next_number_preview', 'AC-025');
        $this->assertSame('AC-025', $this->issued()['number']);
        $this->putJson('/api/finance/settings', [...$settings, 'next_number' => 5])->assertJsonValidationErrorFor('next_number');
        $this->putJson('/api/finance/settings', [...$settings, 'number_prefix' => 'ក-1'])->assertJsonValidationErrorFor('number_prefix');
        $this->assertSame('AC-026', $this->issued()['number']);
    }

    public function test_each_company_counts_on_its_own(): void
    {
        $this->issued();
        [$other, $boss] = $this->financeCompany('Beta');
        $this->actingAs($boss);
        $customer = $this->postJson('/api/finance/customers', ['kind' => 'individual', 'name_km' => 'ដារ៉ា'])->assertCreated()->json('id');
        $id = $this->postJson('/api/finance/invoices', $this->draft(['customer_id' => $customer]))->assertCreated()->json('id');
        $this->postJson("/api/finance/invoices/{$id}/issue")->assertJsonPath('number', 'INV-2027-0001');
    }

    public function test_an_issued_invoice_cannot_be_changed_deleted_or_issued_again(): void
    {
        $id = $this->issued()['id'];

        $this->putJson("/api/finance/invoices/{$id}", $this->draft())->assertUnprocessable();
        $this->deleteJson("/api/finance/invoices/{$id}")->assertUnprocessable();
        $this->postJson("/api/finance/invoices/{$id}/issue")->assertUnprocessable();
        $this->assertDatabaseHas('invoice_counters', ['next_number' => 2]);

        $this->expectException(LogicException::class);
        Invoice::query()->find($id)->update(['total' => '1']);
    }

    public function test_an_issued_invoice_keeps_its_print_whatever_changes_later(): void
    {
        $id = $this->issued()['id'];
        $before = $this->getJson("/api/finance/invoices/{$id}/html")->assertOk()->assertJsonPath('receipt', false)->json('html');
        $this->assertStringContainsString('INV-2027-0001', $before);
        $this->assertStringContainsString('Sokha Trading', $before);
        $this->assertStringContainsString('ថ្ងៃទី១០ ខែមីនា ឆ្នាំ២០២៧', $before);

        $this->customer->update(['name_en' => 'Renamed', 'address_en' => 'Elsewhere']);
        $this->putJson('/api/finance/settings/look', ['template_code' => 'mart', 'accent' => '#ff0000', 'language' => 'en', 'hidden_fields' => ['barcode']])->assertOk();

        $this->assertSame($before, $this->getJson("/api/finance/invoices/{$id}/html")->json('html'));
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('customer.name_en', 'Sokha Trading');
    }

    public function test_a_draft_prints_without_a_stamp_and_a_cancelled_invoice_with_one(): void
    {
        $id = $this->actingAs($this->admin)->postJson('/api/finance/invoices', $this->draft())->json('id');
        $this->assertStringNotContainsString('class="stamp"', $this->getJson("/api/finance/invoices/{$id}/html")->assertOk()->json('html'));

        $issued = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$issued}/cancel", ['reason' => 'Wrong price'])->assertOk();
        $this->assertStringContainsString('class="stamp"', $this->getJson("/api/finance/invoices/{$issued}/html")->json('html'));
    }

    public function test_the_official_design_with_plain_running_numbers(): void
    {
        $this->actingAs($this->admin);
        $settings = $this->getJson('/api/finance/settings')->json();
        $this->putJson('/api/finance/settings', [...$settings, 'name_en' => 'Acme', 'number_prefix' => null, 'number_padding' => 7, 'number_yearly' => false, 'next_number' => 2564])->assertOk();
        $this->putJson('/api/finance/settings/look', ['template_code' => 'official', 'accent' => '#14532d', 'language' => 'both', 'hidden_fields' => ['due_date', 'barcode', 'qr']])->assertOk();

        $invoice = $this->issued();
        $this->assertSame('0002564', $invoice['number']);
        $html = $this->getJson("/api/finance/invoices/{$invoice['id']}/html")->assertOk()->json('html');
        foreach (['Supplier Signature &amp; Stamp', '$110.00', '451,000', 'Acme'] as $text) {
            $this->assertStringContainsString($text, $html);
        }
        $this->assertStringNotContainsString('Due date', $html);
        $this->assertStringNotContainsString('data:image/svg+xml', $html);
    }

    public function test_every_design_draws_in_every_language_and_hidden_fields_stay_off(): void
    {
        $this->actingAs($this->admin);
        foreach (InvoiceTemplate::query()->pluck('code') as $template) {
            foreach (['both', 'km', 'en'] as $language) {
                $look = ['template_code' => $template, 'accent' => '#0f5c4a', 'language' => $language];
                $html = $this->postJson('/api/finance/settings/preview', [...$look, 'hidden_fields' => []])->assertOk()->json('html');
                $this->assertStringContainsString($language === 'km' ? 'ក្រុមហ៊ុន អតិថិជនគំរូ' : 'Sample Customer', $html);
                $this->assertStringContainsString('K001-000000000', $html);
                $this->assertSame(2, substr_count($html, 'data:image/svg+xml'), "{$template} {$language}: barcode and QR");

                $less = $this->postJson('/api/finance/settings/preview', [...$look, 'hidden_fields' => ['barcode', 'qr', 'customer_tin']])->json('html');
                $this->assertStringNotContainsString('data:image/svg+xml', $less);
                $this->assertStringNotContainsString('K001-000000000', $less);
            }
        }
    }

    public function test_text_typed_by_people_is_never_run_as_html(): void
    {
        $id = $this->issued(['notes' => '<script>alert(1)</script>'])['id'];
        $this->assertStringNotContainsString('<script>', $this->getJson("/api/finance/invoices/{$id}/html")->json('html'));
    }

    public function test_cancelling_needs_a_reason_and_is_logged(): void
    {
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/cancel")->assertJsonValidationErrorFor('reason');
        $this->postJson("/api/finance/invoices/{$id}/cancel", ['reason' => 'Duplicate'])->assertOk();
        $this->postJson("/api/finance/invoices/{$id}/cancel", ['reason' => 'Again'])->assertUnprocessable();

        $log = AuditLog::query()->where('event', 'invoice.cancelled')->sole();
        $this->assertSame(['INV-2027-0001', 'Duplicate', $this->admin->id], [$log->subject_label, $log->reason, $log->actor_id]);
        $this->assertStringContainsString('Cancelled', $this->getJson("/api/finance/invoices/{$id}/html")->json('html'));
    }

    public function test_bad_invoices_are_refused(): void
    {
        $this->actingAs($this->admin);
        $item = $this->draft()['items'][0];
        foreach ([
            'customer_id' => ['customer_id' => 999999],
            'due_date' => ['due_date' => '2027-03-01'],
            'items' => ['items' => []],
            'items.0.quantity' => ['items' => [[...$item, 'quantity' => '-1']]],
            'items.0.discount_value' => ['items' => [[...$item, 'discount_value' => '101']]],
            'discount_value' => ['discount_value' => '101'],
            'exchange_rate' => ['exchange_rate' => '41'],
        ] as $field => $changes) {
            $this->postJson('/api/finance/invoices', $this->draft($changes))->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrorFor($field);
        }
        $this->postJson('/api/finance/invoices', $this->draft(['items' => [[...$item, 'quantity' => '9999999', 'unit_price' => '9999999999']]]))->assertJsonValidationErrorFor('items');

        // A free invoice may be drafted, but not issued.
        $id = $this->postJson('/api/finance/invoices', $this->draft(['items' => [[...$item, 'unit_price' => '0']]]))->json('id');
        $this->postJson("/api/finance/invoices/{$id}/issue")->assertJsonValidationErrorFor('items');
        $this->assertDatabaseMissing('invoice_counters', ['next_number' => 2]);
    }

    public function test_the_list_filters_and_counts_overdue(): void
    {
        $this->issued(['issue_date' => '2027-01-01', 'due_date' => '2027-01-15']);
        $this->issued(['type' => 'commercial']);
        $this->postJson('/api/finance/invoices', $this->draft());

        $this->getJson('/api/finance/invoices')->assertOk()->assertJsonPath('total', 3)->assertJsonPath('counts.issued', 2)->assertJsonPath('counts.draft', 1)->assertJsonPath('counts.overdue', 1);
        $this->getJson('/api/finance/invoices?status=overdue')->assertJsonPath('total', 1)->assertJsonPath('data.0.is_overdue', true)->assertJsonPath('counts.all', 3);
        $this->getJson('/api/finance/invoices?type=commercial')->assertJsonPath('total', 1);
        $this->getJson('/api/finance/invoices?search=sokha')->assertJsonPath('total', 3);
        $this->getJson('/api/finance/invoices?search=0002')->assertJsonPath('total', 1);
        $this->getJson('/api/v1/finance/invoices')->assertOk()->assertJsonPath('total', 3);

        // The Excel export reads the list a page at a time and needs the VAT of each.
        $this->getJson('/api/finance/invoices?status=issued&per_page=100&page=2')->assertOk()->assertJsonPath('last_page', 1)->assertJsonCount(0, 'data');
        $this->getJson('/api/finance/invoices')->assertJsonPath('data.0.vat_amount', '10.00');
    }
}
