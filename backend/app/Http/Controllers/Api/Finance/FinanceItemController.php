<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Models\FinanceItem;
use App\Models\Invoice;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Saved products and services. Deleting one is safe: invoices keep their own copy of the text and price. */
class FinanceItemController extends Controller
{
    public function index()
    {
        return FinanceItem::query()->orderByRaw('coalesce(name_en, name_km)')->orderBy('id')->get();
    }

    public function store(Request $request)
    {
        $item = FinanceItem::query()->create([...$this->validated($request), 'company_id' => $request->user()->company_id]);

        return response()->json($item->refresh(), 201);
    }

    public function update(Request $request, FinanceItem $item)
    {
        $item->update($this->validated($request));

        return $item;
    }

    public function destroy(FinanceItem $item)
    {
        $item->delete();

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kind' => ['required', Rule::in(FinanceItem::KINDS)],
            'name_en' => ['nullable', 'required_without:name_km', 'string', 'max:255'],
            'name_km' => ['nullable', 'string', 'max:255'],
            'unit' => ['nullable', 'string', 'max:30'],
            'unit_price' => ['required', 'numeric', 'decimal:0,4', 'min:0', 'max:9999999999'],
            'currency' => ['required', Rule::in(Invoice::CURRENCIES)],
            'taxable' => ['required', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }
}
