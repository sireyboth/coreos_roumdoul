<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\PaymentRequest;
use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Services\Finance\InvoicePaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

class InvoicePaymentController extends Controller
{
    public function __construct(private InvoicePaymentService $payments) {}

    public function index(Request $request)
    {
        $filters = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'method' => ['nullable', Rule::in(InvoicePayment::METHODS)],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        return InvoicePayment::query()
            // Through the invoice, so its branch limits apply to its payments too.
            ->whereHas('invoice', fn ($q) => $q->when($filters['search'] ?? null, fn ($q, $text) => $q->where(fn ($q) => $q
                ->whereLike('number', "%{$text}%")
                ->orWhereHas('customer', fn ($q) => $q->whereLike('name_en', "%{$text}%")->orWhereLike('name_km', "%{$text}%")))))
            ->when($filters['from'] ?? null, fn ($q, $date) => $q->whereDate('paid_on', '>=', $date))
            ->when($filters['to'] ?? null, fn ($q, $date) => $q->whereDate('paid_on', '<=', $date))
            ->when($filters['method'] ?? null, fn ($q, $method) => $q->where('method', $method))
            ->with(['invoice.customer', 'createdBy:id,name', 'reversal:id,reverses_id'])
            ->orderByDesc('paid_on')->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 25)
            ->through(fn (InvoicePayment $payment) => [
                ...self::present($payment),
                'invoice' => [
                    ...$payment->invoice->only(['id', 'number', 'currency']),
                    'customer' => collect($payment->invoice->snapshot['customer'] ?? [])->only(['name_en', 'name_km']),
                ],
            ]);
    }

    public function store(PaymentRequest $request, Invoice $invoice)
    {
        $payment = $this->payments->record($request->user(), $invoice, $request->validated());

        return response()->json(self::present($payment), 201);
    }

    public function reverse(Request $request, InvoicePayment $payment)
    {
        abort_unless($payment->invoice()->exists(), 404); // Outside the user's branches.
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return self::present($this->payments->reverse($request->user(), $payment, $data['reason']));
    }

    /**
     * @param  Collection<int, InvoicePayment>  $payments
     * @return array<int, array<string, mixed>>
     */
    public static function rows(Collection $payments): array
    {
        return $payments->map(self::present(...))->values()->all();
    }

    /** @return array<string, mixed> */
    private static function present(InvoicePayment $payment): array
    {
        return [
            ...$payment->only(['id', 'invoice_id', 'reverses_id', 'method', 'currency', 'amount', 'exchange_rate', 'applied_amount', 'withheld_amount', 'reference', 'received_by', 'notes', 'reason']),
            'paid_on' => $payment->paid_on->toDateString(),
            'is_reversed' => $payment->reversal !== null,
            'created_by_name' => $payment->createdBy?->name,
        ];
    }
}
