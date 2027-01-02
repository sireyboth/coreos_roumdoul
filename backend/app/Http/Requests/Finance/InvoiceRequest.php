<?php

namespace App\Http\Requests\Finance;

use App\Models\Branch;
use App\Models\Invoice;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** A draft invoice, new or changed. Whether its customer and products exist is checked in InvoiceService. */
class InvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // The routes check module and permission.
    }

    /**
     * The fields the totals depend on. Also used alone, to work out the totals while typing.
     *
     * @return array<string, array<int, mixed>>
     */
    public static function moneyRules(): array
    {
        return [
            'type' => ['required', Rule::in(Invoice::TYPES)],
            'currency' => ['required', Rule::in(Invoice::CURRENCIES)],
            // Riel for one dollar. The range catches a slipped digit.
            'exchange_rate' => ['required', 'numeric', 'decimal:0,2', 'min:1000', 'max:20000'],
            'vat_rate' => ['required_if:type,vat', 'nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:100'],
            'prices_include_vat' => ['required', 'boolean'],
            'discount_type' => ['required', Rule::in(['percent', 'fixed'])],
            'discount_value' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999999', Rule::when(fn ($input) => ($input['discount_type'] ?? null) === 'percent', 'max:100')],
            'items' => ['required', 'array', 'list', 'min:1', 'max:200'],
            'items.*.quantity' => ['required', 'numeric', 'decimal:0,3', 'gt:0', 'max:9999999'],
            'items.*.unit_price' => ['required', 'numeric', 'decimal:0,4', 'min:0', 'max:9999999999'],
            'items.*.discount_type' => ['required', Rule::in(['percent', 'fixed'])],
            'items.*.discount_value' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999999'],
            'items.*.taxable' => ['required', 'boolean'],
        ];
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            ...self::moneyRules(),
            'customer_id' => ['required', 'integer'],
            'branch_id' => ['nullable', 'integer'],
            'issue_date' => ['required', 'date_format:Y-m-d'],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:issue_date'],
            'exchange_rate_date' => ['required', 'date_format:Y-m-d'],
            'description' => ['nullable', 'string', 'max:500'],
            'payment_terms' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'client_key' => ['nullable', 'string', 'max:64'],
            'items.*.finance_item_id' => ['nullable', 'integer'],
            'items.*.description' => ['nullable', 'required_without:items.*.description_km', 'string', 'max:500'],
            'items.*.description_km' => ['nullable', 'string', 'max:500'],
            'items.*.unit' => ['nullable', 'string', 'max:30'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            foreach ((array) $this->input('items') as $i => $item) {
                if (is_array($item) && ($item['discount_type'] ?? null) === 'percent' && is_numeric($item['discount_value'] ?? null) && $item['discount_value'] > 100) {
                    $validator->errors()->add("items.{$i}.discount_value", __('A discount can\'t be more than 100%.'));
                }
            }

            // Someone limited to some branches must say which one, or they couldn't see their own invoice.
            $allowed = Invoice::branchesOpenTo($this->user());
            $branch = $this->input('branch_id');
            if ($branch === null ? $allowed !== null : ($allowed !== null && ! in_array((int) $branch, $allowed, true)) || ! Branch::query()->whereKey($branch)->exists()) {
                $validator->errors()->add('branch_id', __('Choose a branch you can use.'));
            }
        });
    }
}
