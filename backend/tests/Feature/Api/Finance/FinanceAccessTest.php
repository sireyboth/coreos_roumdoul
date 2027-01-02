<?php

namespace Tests\Feature\Api\Finance;

use App\Models\CompanyModuleEntitlement;
use App\Models\CompanyRole;
use App\Models\FinanceItem;
use App\Models\FinanceSetting;
use App\Models\Invoice;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class FinanceAccessTest extends FinanceTestCase
{
    public function test_another_company_can_reach_nothing(): void
    {
        $invoice = $this->issued();
        $payment = $this->postJson("/api/finance/invoices/{$invoice['id']}/payments", $this->payment())->json('id');
        $item = $this->postJson('/api/finance/items', ['kind' => 'product', 'name_en' => 'Chair', 'unit_price' => 5, 'currency' => 'USD', 'taxable' => true])->assertCreated()->json('id');
        $token = Invoice::query()->value('link_token');
        $branch = $this->branch('North');

        [, $boss] = $this->financeCompany('Beta');
        $this->actingAs($boss);
        foreach (["invoices/{$invoice['id']}", "invoices/{$invoice['id']}/html", "invoices/open/{$token}", "customers/{$this->customer->id}"] as $path) {
            $this->getJson("/api/finance/{$path}")->assertNotFound();
        }
        $this->putJson("/api/finance/invoices/{$invoice['id']}", $this->draft())->assertJsonMissing(['number' => $invoice['number']]);
        $this->postJson("/api/finance/invoices/{$invoice['id']}/cancel", ['reason' => 'x'])->assertNotFound();
        $this->postJson("/api/finance/invoices/{$invoice['id']}/payments", $this->payment())->assertNotFound();
        $this->postJson("/api/finance/payments/{$payment}/reverse", ['reason' => 'x'])->assertNotFound();
        $this->deleteJson("/api/finance/items/{$item}")->assertNotFound();
        foreach (['invoices', 'payments'] as $list) {
            $this->getJson("/api/finance/{$list}")->assertOk()->assertJsonPath('total', 0);
        }
        $this->getJson('/api/finance/dashboard')->assertJsonPath('received', '0.00')->assertJsonPath('customers', []);

        // Nor put the other company's records on an invoice of its own.
        $this->postJson('/api/finance/invoices', $this->draft())->assertJsonValidationErrorFor('customer_id');
        $own = $this->postJson('/api/finance/customers', ['kind' => 'company', 'name_en' => 'Own'])->json('id');
        $line = [...$this->draft()['items'][0], 'finance_item_id' => $item];
        $this->postJson('/api/finance/invoices', $this->draft(['customer_id' => $own, 'items' => [$line]]))->assertJsonValidationErrorFor('items');
        $this->postJson('/api/finance/invoices', $this->draft(['customer_id' => $own, 'branch_id' => $branch->id]))->assertJsonValidationErrorFor('branch_id');
    }

    public function test_every_right_is_separate(): void
    {
        $id = $this->issued()['id'];
        $payment = $this->postJson("/api/finance/invoices/{$id}/payments", $this->payment())->json('id');
        $draft = $this->postJson('/api/finance/invoices', $this->draft())->json('id');
        $look = ['template_code' => 'modern', 'accent' => '#112233', 'language' => 'km', 'hidden_fields' => []];

        foreach ([
            'customers.view' => ['GET', 'customers', []],
            'customers.manage' => ['POST', 'customers', ['kind' => 'company', 'name_en' => 'New']],
            'finance_items.view' => ['GET', 'items', []],
            'finance_items.manage' => ['POST', 'items', ['kind' => 'service', 'name_en' => 'Repair', 'unit_price' => 1, 'currency' => 'USD', 'taxable' => false]],
            'invoices.view' => ['GET', "invoices/{$id}", []],
            'invoices.manage' => ['POST', 'invoices', $this->draft()],
            'invoices.issue' => ['POST', "invoices/{$draft}/issue", []],
            'invoice_payments.view' => ['GET', 'payments', []],
            'invoice_payments.manage' => ['POST', "invoices/{$id}/payments", $this->payment(['amount' => '1'])],
            'invoice_payments.reverse' => ['POST', "payments/{$payment}/reverse", ['reason' => 'x']],
            'finance_settings.view' => ['GET', 'settings', []],
            'finance_settings.templates' => ['PUT', 'settings/look', $look],
            'finance_reports.view' => ['GET', 'dashboard', []],
            'invoices.cancel' => ['POST', "invoices/{$draft}/cancel", ['reason' => 'x']],
        ] as $permission => [$method, $path, $body]) {
            $others = array_diff(['customers.view', 'customers.manage', 'finance_items.view', 'finance_items.manage', 'invoices.view', 'invoices.manage', 'invoices.issue', 'invoices.cancel', 'invoice_payments.view', 'invoice_payments.manage', 'invoice_payments.reverse', 'finance_settings.view', 'finance_settings.manage', 'finance_settings.templates', 'finance_reports.view'], [$permission]);
            $this->actingAs($this->userWith($others))->json($method, "/api/finance/{$path}", $body)->assertForbidden();
            $this->actingAs($this->userWith([$permission]))->json($method, "/api/finance/{$path}", $body)->assertSuccessful();
        }

        // Seeing an invoice is not seeing what was paid, by whom.
        $this->actingAs($this->userWith(['invoices.view']))->getJson("/api/finance/invoices/{$id}")->assertJsonPath('payments', null);
        $this->actingAs($this->userWith(['finance_settings.templates']))->putJson('/api/finance/settings', [])->assertForbidden();
    }

    public function test_staff_and_managers_get_nothing_by_default_and_the_module_can_be_off(): void
    {
        foreach (['manager', 'employee'] as $role) {
            $this->assertSame([], CompanyRole::query()->where('company_id', $this->company->id)->where('code', $role)->sole()->permissions()->where(fn ($q) => $q->where('code', 'like', 'invoice%')->orWhere('code', 'like', 'finance%')->orWhere('code', 'like', 'customers%'))->pluck('code')->all());
        }
        CompanyModuleEntitlement::query()->update(['is_enabled' => false]);
        $this->actingAs($this->admin->fresh())->getJson('/api/finance/invoices')->assertForbidden();
    }

    public function test_someone_limited_to_a_branch_sees_and_writes_only_that_branch(): void
    {
        [$north, $south] = [$this->branch('North'), $this->branch('South')];
        $mine = $this->issued(['branch_id' => $north->id]);
        $theirs = $this->issued(['branch_id' => $south->id]);
        $whole = $this->issued();
        $payment = $this->postJson("/api/finance/invoices/{$theirs['id']}/payments", $this->payment())->json('id');

        $user = $this->userWith(['invoices.view', 'invoices.manage', 'invoice_payments.view', 'invoice_payments.reverse', 'finance_reports.view', 'audit.view'], [$north]);
        $this->actingAs($user);
        $this->getJson('/api/finance/invoices')->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $mine['id']);
        $this->getJson("/api/finance/invoices/{$theirs['id']}")->assertNotFound();
        $this->getJson("/api/finance/invoices/{$whole['id']}")->assertNotFound();
        $this->getJson('/api/finance/payments')->assertJsonPath('total', 0);
        $this->postJson("/api/finance/payments/{$payment}/reverse", ['reason' => 'x'])->assertNotFound();
        $this->getJson('/api/finance/dashboard')->assertJsonPath('invoiced', '110.00')->assertJsonPath('received', '0.00');
        $this->getJson('/api/audit-logs?module=finance')->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/finance/options')->assertJsonPath('branch_required', true)->assertJsonCount(1, 'branches');
        $this->postJson('/api/finance/invoices', $this->draft())->assertJsonValidationErrorFor('branch_id');
        $this->postJson('/api/finance/invoices', $this->draft(['branch_id' => $south->id]))->assertJsonValidationErrorFor('branch_id');
        $this->postJson('/api/finance/invoices', $this->draft(['branch_id' => $north->id]))->assertCreated();
    }

    public function test_a_billed_customer_is_hidden_not_deleted(): void
    {
        $this->issued();
        $this->deleteJson("/api/finance/customers/{$this->customer->id}")->assertUnprocessable();
        $this->putJson("/api/finance/customers/{$this->customer->id}", ['kind' => 'company', 'name_en' => 'Sokha', 'is_active' => false])->assertOk();
        $this->getJson('/api/finance/options')->assertJsonPath('customers', []);

        $unused = $this->postJson('/api/finance/customers', ['kind' => 'company', 'name_en' => 'Unused'])->json('id');
        $this->deleteJson("/api/finance/customers/{$unused}")->assertNoContent();
        $this->postJson('/api/finance/customers', ['kind' => 'company'])->assertJsonValidationErrorFor('name_en');
    }

    public function test_deleting_a_saved_product_leaves_invoices_alone(): void
    {
        $item = FinanceItem::query()->create(['company_id' => $this->company->id, 'name_en' => 'Chair', 'unit_price' => 100]);
        $id = $this->issued(['items' => [[...$this->draft()['items'][0], 'finance_item_id' => $item->id]]])['id'];
        $this->deleteJson("/api/finance/items/{$item->id}")->assertNoContent();
        $this->getJson("/api/finance/invoices/{$id}")->assertJsonPath('items.0.description', 'Chair')->assertJsonPath('items.0.finance_item_id', null);
    }

    public function test_a_new_logo_does_not_change_invoices_already_issued(): void
    {
        $this->actingAs($this->admin);
        $this->postJson('/api/finance/settings/logo', ['logo' => UploadedFile::fake()->image('a.png', 900, 300)])->assertOk();
        $old = FinanceSetting::query()->value('logo_path');
        $id = $this->issued()['id'];
        $this->assertStringContainsString('data:image/png', $before = $this->getJson("/api/finance/invoices/{$id}/html")->json('html'));

        $this->postJson('/api/finance/settings/logo', ['logo' => UploadedFile::fake()->image('b.png', 100, 100)])->assertOk();
        $this->deleteJson('/api/finance/settings/logo')->assertOk()->assertJsonPath('logo', null);
        Storage::disk(config('filesystems.uploads'))->assertExists($old);
        $this->assertSame($before, $this->getJson("/api/finance/invoices/{$id}/html")->json('html'));
        $this->postJson('/api/finance/settings/logo', ['logo' => UploadedFile::fake()->create('x.pdf', 10)])->assertJsonValidationErrorFor('logo');
    }
}
