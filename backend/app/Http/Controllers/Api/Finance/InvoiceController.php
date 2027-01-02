<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\InvoiceImportRequest;
use App\Http\Requests\Finance\InvoiceRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\FinanceItem;
use App\Models\Invoice;
use App\Services\Finance\FinanceReport;
use App\Services\Finance\FinanceSettings;
use App\Services\Finance\InvoiceCalculator;
use App\Services\Finance\InvoiceDocument;
use App\Services\Finance\InvoiceImporter;
use App\Services\Finance\InvoiceNumberer;
use App\Services\Finance\InvoiceService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Invoices are always found inside the user's company and branches by the model's own scopes, so another's ID is a 404. */
class InvoiceController extends Controller
{
    public function __construct(private InvoiceService $invoices, private FinanceSettings $settings) {}

    public function index(Request $request, FinanceReport $report)
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in([...Invoice::STATUSES, 'overdue', 'open'])],
            'type' => ['nullable', Rule::in(Invoice::TYPES)],
            'currency' => ['nullable', Rule::in(Invoice::CURRENCIES)],
            'customer_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);
        $today = $this->today($request);

        $query = Invoice::query()
            ->when($filters['from'] ?? null, fn ($q, $date) => $q->whereDate('issue_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($q, $date) => $q->whereDate('issue_date', '<=', $date))
            ->when($filters['search'] ?? null, fn ($q, $text) => $q->where(fn ($q) => $q
                ->whereLike('number', "%{$text}%")->orWhereLike('description', "%{$text}%")
                ->orWhereHas('customer', fn ($q) => $q->whereLike('name_en', "%{$text}%")->orWhereLike('name_km', "%{$text}%"))));
        $report->matching($query, [...$filters, 'status' => null], $today);

        // The number on each tab: everything but the tab itself applied.
        $counts = (clone $query)->toBase()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');
        $overdue = $report->matching(clone $query, ['status' => 'overdue'], $today)->count();
        $report->matching($query, ['status' => $filters['status'] ?? null], $today);

        $page = $query->with(['customer', 'branch:id,name'])->orderByDesc('issue_date')->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 25)->through(fn (Invoice $invoice) => $this->row($invoice, $today));

        return [
            ...$page->toArray(),
            'counts' => [...collect(Invoice::STATUSES)->mapWithKeys(fn ($status) => [$status => (int) ($counts[$status] ?? 0)]), 'overdue' => $overdue, 'all' => (int) $counts->sum()],
        ];
    }

    /** Everything the invoice form needs to start: who, what, and the company's defaults. */
    public function options(Request $request, InvoiceNumberer $numbers)
    {
        $own = $this->settings->for($this->settings->company($request->user()));
        $allowed = Invoice::branchesOpenTo($request->user());

        return [
            'customers' => Customer::query()->where('is_active', true)->orderByRaw('coalesce(name_en, name_km)')->get(['id', 'kind', 'name_en', 'name_km', 'phone', 'vat_tin', 'address_en', 'address_km']),
            'items' => FinanceItem::query()->where('is_active', true)->orderByRaw('coalesce(name_en, name_km)')->get(),
            'branches' => Branch::query()->when($allowed !== null, fn ($q) => $q->whereIn('id', $allowed))->orderBy('name')->get(['id', 'name']),
            'branch_required' => $allowed !== null,
            'today' => $this->today($request),
            'next_number' => $numbers->preview($own, (int) substr($this->today($request), 0, 4)),
            'defaults' => $own->only(['name_en', 'name_km', 'vat_tin', 'address_en', 'address_km', 'default_currency', 'default_exchange_rate', 'vat_rate', 'due_days', 'payment_terms', 'notes', 'hidden_fields']),
        ];
    }

    /** The totals of an unsaved invoice. Nothing is stored. */
    public function calculate(Request $request, InvoiceCalculator $calculator)
    {
        return $calculator->calculate($request->validate(InvoiceRequest::moneyRules()));
    }

    public function show(Request $request, Invoice $invoice)
    {
        return $this->detail($request, $invoice);
    }

    /** From the QR code on a printed invoice. */
    public function open(string $token)
    {
        return ['id' => Invoice::query()->where('link_token', $token)->firstOrFail()->id];
    }

    public function store(InvoiceRequest $request)
    {
        return response()->json($this->detail($request, $this->invoices->saveDraft($request->user(), $request->validated())), 201);
    }

    /** One old invoice from the Excel import. Its number already here: nothing is changed. */
    public function import(InvoiceImportRequest $request, InvoiceImporter $importer)
    {
        abort_if($request->wasPaid() && ! $request->user()->hasCompanyPermission('invoice_payments.manage'), 403, __('You can\'t record payments, so leave the paid columns empty.'));
        $invoice = $importer->import($request->user(), $request->validated());

        return response()->json(['created' => $invoice !== null, 'id' => $invoice?->id], $invoice ? 201 : 200);
    }

    public function update(InvoiceRequest $request, Invoice $invoice)
    {
        return $this->detail($request, $this->invoices->saveDraft($request->user(), $request->validated(), $invoice));
    }

    public function destroy(Invoice $invoice)
    {
        $this->invoices->deleteDraft($invoice);

        return response()->noContent();
    }

    public function issue(Request $request, Invoice $invoice)
    {
        return $this->detail($request, $this->invoices->issue($request->user(), $invoice));
    }

    public function cancel(Request $request, Invoice $invoice)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return $this->detail($request, $this->invoices->cancel($request->user(), $invoice, $data['reason']));
    }

    /** The printable page. `receipt`: made for an 80 mm receipt printer, not A4. */
    public function html(Invoice $invoice, InvoiceDocument $document)
    {
        $template = $invoice->template_code ?? $this->settings->template($this->settings->for($invoice->company))->code;

        return ['html' => $document->html($invoice), 'name' => $invoice->number ?? __('Draft invoice'), 'receipt' => $template === 'mart'];
    }

    private function today(Request $request): string
    {
        return $this->settings->today($request->user());
    }

    /** @return array<string, mixed> */
    private function row(Invoice $invoice, string $today): array
    {
        return [
            ...$invoice->only(['id', 'number', 'type', 'status', 'currency', 'vat_amount', 'total', 'balance', 'amount_paid', 'amount_withheld', 'branch_id']),
            'issue_date' => $invoice->issue_date->toDateString(),
            'due_date' => $invoice->due_date->toDateString(),
            'is_overdue' => $invoice->isOverdue($today),
            'paid_before_cancelling' => $invoice->paidBeforeCancelling(),
            // An issued invoice shows the name it was issued to, even if the customer was renamed.
            'customer' => ['id' => $invoice->customer_id, ...collect($invoice->snapshot['customer'] ?? $invoice->customer->toArray())->only(['name_en', 'name_km'])],
            'branch' => $invoice->branch?->name,
        ];
    }

    /** @return array<string, mixed> */
    private function detail(Request $request, Invoice $invoice): array
    {
        $invoice->unsetRelations()->load(['customer', 'items', 'branch:id,name', 'createdBy:id,name']);

        return [
            ...$invoice->makeHidden(['customer', 'branch', 'link_token', 'issued_by', 'cancelled_by', 'created_by'])->toArray(),
            ...$this->row($invoice, $this->today($request)),
            'created_by_name' => $invoice->createdBy?->name,
            'payments' => $request->user()->hasCompanyPermission('invoice_payments.view') ? InvoicePaymentController::rows($invoice->payments()->with(['createdBy:id,name', 'reversal:id,reverses_id'])->get()) : null,
        ];
    }
}
