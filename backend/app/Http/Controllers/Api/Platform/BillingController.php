<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\InvoiceIndexRequest;
use App\Http\Requests\Platform\IssueInvoiceRequest;
use App\Http\Requests\Platform\PayInvoiceRequest;
use App\Http\Requests\Platform\VoidInvoiceRequest;
use App\Models\PlatformInvoice;
use App\Services\Platform\Billing\InvoiceBook;
use App\Services\Platform\Companies\CompanyDirectory;
use Illuminate\Http\Request;

class BillingController extends Controller
{
    public function __construct(private readonly InvoiceBook $invoices) {}

    public function index(InvoiceIndexRequest $request)
    {
        $data = $request->validated();

        return response()->json([
            'invoices' => $this->invoices->paginate($data['search'] ?? null, $data['status'] ?? null),
            'totals' => $this->invoices->totals(),
        ]);
    }

    public function companies(Request $request, CompanyDirectory $companies)
    {
        return response()->json($companies->find($request->string('search')->limit(100, '')->toString()));
    }

    public function store(IssueInvoiceRequest $request)
    {
        $this->invoices->issue($request->validated(), $request->user()->id);

        return response()->json(null, 201);
    }

    public function pay(PayInvoiceRequest $request, PlatformInvoice $invoice)
    {
        $data = $request->validated();
        $this->invoices->markPaid($invoice, $data['paid_on'], $data['payment_method'] ?? null);

        return response()->noContent();
    }

    public function void(VoidInvoiceRequest $request, PlatformInvoice $invoice)
    {
        $this->invoices->void($invoice, $request->validated()['reason']);

        return response()->noContent();
    }
}
