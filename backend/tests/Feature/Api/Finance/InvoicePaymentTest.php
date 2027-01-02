<?php

namespace Tests\Feature\Api\Finance;

use App\Models\AuditLog;
use App\Models\InvoicePayment;
use LogicException;

class InvoicePaymentTest extends FinanceTestCase
{
    public function test_part_payments_then_the_rest(): void
    {
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['method' => 'khqr', 'reference' => 'TX1']))->assertCreated()->assertJsonPath('received_by', 'Boss');
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'partly_paid')->assertJsonPath('balance', '60.00')->assertJsonPath('payments.0.reference', 'TX1');

        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '60.01']))->assertJsonValidationErrorFor('amount');
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '60']))->assertCreated();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'paid')->assertJsonPath('balance', '0.00')->assertJsonPath('amount_paid', '110.00');
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '1']))->assertUnprocessable();
        $this->assertSame(2, AuditLog::query()->where('event', 'invoice_payment.recorded')->where('subject_label', 'INV-2027-0001')->count());
    }

    public function test_a_dollar_invoice_can_be_paid_in_riel(): void
    {
        $id = $this->issued(['items' => [[...$this->draft()['items'][0], 'unit_price' => '10.03']]])['id']; // $11.03 = 45,223 riel
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['currency' => 'KHR', 'amount' => '20500']))->assertCreated()->assertJsonPath('applied_amount', '5.00');
        // 24,723 riel left: paid with the nearest notes, 24,700. Close enough to settle it.
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['currency' => 'KHR', 'amount' => '24700']))->assertCreated()->assertJsonPath('applied_amount', '6.03')->assertJsonPath('amount', '24700.00');
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'paid');
    }

    public function test_tax_kept_back_by_the_customer_settles_the_invoice_but_is_not_money_received(): void
    {
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '95', 'withheld_amount' => '15']))->assertCreated();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'paid')->assertJsonPath('amount_paid', '95.00')->assertJsonPath('amount_withheld', '15.00');
        $this->getJson('/api/finance/dashboard')->assertJsonPath('received', '95.00')->assertJsonPath('withheld', '15.00')->assertJsonPath('invoiced', '110.00');
    }

    public function test_a_paid_invoice_can_be_cancelled_and_keeps_its_payment(): void
    {
        $id = $this->issued()['id'];
        $payment = $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '110']))->json('id');
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'paid')->assertJsonPath('paid_before_cancelling', null);

        $this->postJson("/api/finance/invoices/{$id}/cancel")->assertJsonValidationErrorFor('reason');
        $this->postJson("/api/finance/invoices/{$id}/cancel", ['reason' => 'Wrong customer'])->assertOk();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'cancelled')->assertJsonPath('paid_before_cancelling', 'paid')
            ->assertJsonPath('amount_paid', '110.00')->assertJsonPath('balance', '0.00')->assertJsonCount(1, 'payments');
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '1']))->assertUnprocessable();

        // The money is given back: nothing was kept, and the invoice must not be owed again.
        $this->postJson("/api/finance/payments/{$payment}/reverse", ['reason' => 'Refunded'])->assertOk();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'cancelled')->assertJsonPath('paid_before_cancelling', null)
            ->assertJsonPath('amount_paid', '0.00')->assertJsonPath('balance', '0.00');
    }

    public function test_a_part_paid_invoice_can_be_cancelled(): void
    {
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '40']))->assertSuccessful();
        $this->postJson("/api/finance/invoices/{$id}/cancel", ['reason' => 'x'])->assertOk();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'cancelled')->assertJsonPath('paid_before_cancelling', 'partly_paid')->assertJsonPath('balance', '0.00');
    }

    public function test_a_reversal_is_a_new_row_and_opens_the_invoice_again(): void
    {
        $id = $this->issued()['id'];
        $payment = $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '110']))->json('id');

        $this->postJson("/api/finance/payments/{$payment}/reverse")->assertJsonValidationErrorFor('reason');
        $reversal = $this->postJson("/api/finance/payments/{$payment}/reverse", ['reason' => 'Bounced'])->assertOk()->assertJsonPath('amount', '-110.00')->assertJsonPath('reverses_id', $payment)->json('id');
        $this->postJson("/api/finance/payments/{$payment}/reverse", ['reason' => 'Again'])->assertUnprocessable();
        $this->postJson("/api/finance/payments/{$reversal}/reverse", ['reason' => 'Undo'])->assertUnprocessable();

        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('status', 'issued')->assertJsonPath('balance', '110.00')->assertJsonCount(2, 'payments')->assertJsonPath('payments.0.is_reversed', true);
        $this->assertDatabaseHas('invoice_payments', ['id' => $payment, 'amount' => 110]);
        $this->postJson("/api/finance/invoices/{$id}/cancel", ['reason' => 'x'])->assertOk();

        $this->expectException(LogicException::class);
        InvoicePayment::query()->find($payment)->delete();
    }

    public function test_a_paid_invoice_prints_a_stamp_with_the_last_payment_date_until_it_is_reversed(): void
    {
        $id = $this->issued()['id'];
        $html = fn () => $this->getJson("/api/finance/invoices/{$id}/html")->assertOk()->json('html');
        $unpaid = $html();

        // A payment that was reversed doesn't count, even with the latest date.
        $wrong = $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '20', 'paid_on' => '2027-03-10']))->json('id');
        $this->postJson("/api/finance/payments/{$wrong}/reverse", ['reason' => 'Wrong invoice'])->assertOk();
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '50', 'paid_on' => '2027-03-08']))->assertCreated();
        $this->assertSame($unpaid, $html(), 'partly paid: no stamp');

        $last = $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '60', 'paid_on' => '2027-03-09']))->json('id');
        $this->assertStringContainsString('class="stamp paid"', $paid = $html());
        $this->assertMatchesRegularExpression('#PAID &middot; 09/03/2027</div>#', $paid);

        $this->postJson("/api/finance/payments/{$last}/reverse", ['reason' => 'Bounced'])->assertOk();
        $this->assertSame($unpaid, $html());
    }

    public function test_the_same_payment_sent_twice_counts_once(): void
    {
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['client_key' => 'k1']))->assertCreated();
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['client_key' => 'k1']))->assertCreated();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('balance', '60.00')->assertJsonCount(1, 'payments');
    }

    public function test_drafts_future_dates_and_nothing_are_refused(): void
    {
        $draft = $this->actingAs($this->admin)->postJson('/api/finance/invoices', $this->draft())->json('id');
        $this->postJson("/api/finance/invoices/{$draft}/payments", $this->payment())->assertUnprocessable();
        $id = $this->issued()['id'];
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['paid_on' => '2027-03-11']))->assertJsonValidationErrorFor('paid_on');
        $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment(['amount' => '0']))->assertJsonValidationErrorFor('amount');
    }

    public function test_the_overview_keeps_invoiced_and_received_and_the_currencies_apart(): void
    {
        $january = $this->issued(['issue_date' => '2027-01-05', 'due_date' => '2027-01-20']);
        $this->issued();
        $this->issued(['currency' => 'KHR', 'type' => 'commercial', 'items' => [[...$this->draft()['items'][0], 'unit_price' => '400000']]]);
        $this->postJson("/api/finance/invoices/{$january['id']}/payments", $this->payment());

        $this->getJson('/api/finance/dashboard')->assertOk()
            ->assertJsonPath('currency', 'USD')->assertJsonPath('invoiced', '110.00')->assertJsonPath('received', '50.00')->assertJsonPath('outstanding', '170.00')->assertJsonPath('overdue', '60.00')->assertJsonPath('overdue_count', 1)->assertJsonPath('counts.overdue', 0)
            ->assertJsonCount(6, 'months')->assertJsonPath('months.3', ['month' => '2027-01', 'invoiced' => '110.00', 'received' => '0.00']);
        $this->getJson('/api/finance/dashboard?from=2027-01-01&to=2027-03-31')->assertJsonPath('invoiced', '220.00')->assertJsonPath('overdue', '60.00')->assertJsonPath('counts.overdue', 1)->assertJsonPath('counts.partly_paid', 1);
        $this->getJson('/api/finance/dashboard?currency=KHR')->assertJsonPath('invoiced', '400000.00')->assertJsonPath('received', '0.00');
        $this->getJson('/api/finance/payments?search=sokha')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.invoice.number', 'INV-2027-0001');
    }
}
