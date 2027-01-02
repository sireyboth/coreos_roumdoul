<?php

namespace Tests\Feature\Api\Finance;

use App\Models\Customer;

/** What the PDF and Excel report are made from. */
class FinanceReportTest extends FinanceTestCase
{
    public function test_the_report_adds_up_to_the_overview(): void
    {
        $other = Customer::query()->create(['company_id' => $this->company->id, 'kind' => 'company', 'name_en' => 'Mekong Cafe']);
        $late = $this->issued(['issue_date' => '2027-01-05', 'due_date' => '2027-01-20']);
        $paid = $this->issued(['customer_id' => $other->id]);
        $cancelled = $this->issued();
        $this->issued(['currency' => 'KHR', 'type' => 'commercial', 'items' => [[...$this->draft()['items'][0], 'unit_price' => '400000']]]);
        $this->postJson('/api/finance/invoices', $this->draft())->assertCreated();
        $this->postJson("/api/finance/invoices/{$late['id']}/payments", $this->payment())->assertCreated();
        $wrong = $this->postJson("/api/finance/invoices/{$paid['id']}/payments", $this->payment(['amount' => '10']))->json('id');
        $this->postJson("/api/finance/payments/{$wrong}/reverse", ['reason' => 'Typed wrong'])->assertOk();
        $this->postJson("/api/finance/invoices/{$paid['id']}/payments", $this->payment(['amount' => '110', 'method' => 'khqr']))->assertCreated();
        $this->postJson("/api/finance/invoices/{$cancelled['id']}/cancel", ['reason' => 'Duplicate'])->assertOk();

        $report = $this->getJson('/api/finance/report')->assertOk()
            ->assertJsonPath('from', '2027-03-01')->assertJsonPath('to', '2027-03-31')->assertJsonPath('today', '2027-03-10')
            ->assertJsonPath('invoiced', '110.00')->assertJsonPath('vat', '10.00')->assertJsonPath('received', '160.00')->assertJsonPath('outstanding', '60.00')
            ->assertJsonPath('aging', ['current' => '0.00', 'days_30' => '0.00', 'days_60' => '60.00', 'days_90' => '0.00', 'older' => '0.00'])
            ->assertJsonPath('methods', [['method' => 'cash', 'received' => '50.00'], ['method' => 'khqr', 'received' => '110.00']])
            ->assertJsonPath('by_customer', [
                ['id' => $other->id, 'name_en' => 'Mekong Cafe', 'name_km' => null, 'invoices' => 1, 'invoiced' => '110.00', 'received' => '110.00', 'outstanding' => '0.00'],
                ['id' => $this->customer->id, 'name_en' => 'Sokha Trading', 'name_km' => 'សុខា', 'invoices' => 0, 'invoiced' => '0.00', 'received' => '50.00', 'outstanding' => '60.00'],
            ])
            // The old unpaid invoice is listed although January is outside the dates.
            ->assertJsonCount(1, 'unpaid')->assertJsonPath('unpaid.0.number', $late['number'])->assertJsonPath('unpaid.0.days_late', 49)
            // No draft, and the cancelled one says so.
            ->assertJsonCount(2, 'invoices')->assertJsonPath('invoices.1.status', 'cancelled')
            ->assertJsonCount(4, 'payments')
            ->json();

        $this->assertEquals(160, array_sum(array_column($report['payments'], 'applied_amount')));
        $this->assertArrayNotHasKey('snapshot', $report['invoices'][0]);

        $this->getJson("/api/finance/report?customer_id={$other->id}&from=2027-03-01&to=2027-03-31")->assertJsonCount(1, 'by_customer')->assertJsonCount(0, 'unpaid')->assertJsonPath('received', '110.00');
        $this->getJson('/api/finance/report?currency=KHR')->assertJsonPath('invoiced', '400000.00')->assertJsonCount(1, 'invoices')->assertJsonCount(0, 'payments');
        $this->getJson('/api/finance/report?from=2027-03-31&to=2027-03-01')->assertJsonValidationErrorFor('to');
    }

    public function test_it_shows_only_what_the_person_may_see(): void
    {
        [$north, $south] = [$this->branch('North'), $this->branch('South')];
        $mine = $this->issued(['branch_id' => $north->id]);
        $theirs = $this->issued(['branch_id' => $south->id]);
        $this->postJson("/api/finance/invoices/{$theirs['id']}/payments", $this->payment())->assertCreated();

        $this->actingAs($this->userWith(['invoices.view', 'invoice_payments.view']))->getJson('/api/finance/report')->assertForbidden();

        // Reports alone give the totals, not the single invoices and payments.
        $this->actingAs($this->userWith(['finance_reports.view']))->getJson('/api/finance/report')->assertOk()
            ->assertJsonPath('invoiced', '220.00')->assertJsonPath('invoices', null)->assertJsonPath('unpaid', null)->assertJsonPath('payments', null);

        $this->actingAs($this->userWith(['finance_reports.view', 'invoices.view', 'invoice_payments.view'], [$north]))->getJson('/api/finance/report')->assertOk()
            ->assertJsonPath('invoiced', '110.00')->assertJsonPath('by_customer.0.invoiced', '110.00')->assertJsonPath('by_customer.0.received', '0.00')
            ->assertJsonCount(1, 'invoices')->assertJsonPath('invoices.0.number', $mine['number'])->assertJsonCount(1, 'unpaid')->assertJsonCount(0, 'payments');

        [, $stranger] = $this->financeCompany('Other');
        $this->actingAs($stranger)->getJson("/api/finance/report?customer_id={$this->customer->id}")->assertOk()
            ->assertJsonPath('invoiced', '0.00')->assertJsonPath('by_customer', [])->assertJsonPath('invoices', [])->assertJsonPath('unpaid', []);
    }
}
