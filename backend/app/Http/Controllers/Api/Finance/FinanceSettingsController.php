<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Models\FinanceSetting;
use App\Models\Invoice;
use App\Models\InvoiceTemplate;
use App\Services\Finance\FinanceLogo;
use App\Services\Finance\FinanceSettings;
use App\Services\Finance\InvoiceCalculator;
use App\Services\Finance\InvoiceDocument;
use App\Services\Finance\InvoiceNumberer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FinanceSettingsController extends Controller
{
    public function __construct(private FinanceSettings $settings, private InvoiceNumberer $numbers, private FinanceLogo $logos) {}

    public function show(Request $request)
    {
        return $this->present($request, $this->own($request));
    }

    /** Who the invoices are from, the defaults, tax and numbering. */
    public function update(Request $request)
    {
        $data = $request->validate([
            'name_en' => ['nullable', 'required_without:name_km', 'string', 'max:255'],
            'name_km' => ['nullable', 'string', 'max:255'],
            'address_en' => ['nullable', 'string', 'max:500'],
            'address_km' => ['nullable', 'string', 'max:500'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:255'],
            'vat_tin' => ['nullable', 'string', 'max:50'],
            'default_currency' => ['required', Rule::in(Invoice::CURRENCIES)],
            'default_exchange_rate' => ['nullable', 'numeric', 'decimal:0,2', 'min:1000', 'max:20000'],
            'vat_rate' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:100'],
            'due_days' => ['required', 'integer', 'min:0', 'max:365'],
            'payment_terms' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:1000'],
            // Only what a barcode and a file name can hold.
            'number_prefix' => ['nullable', 'string', 'max:12', 'regex:/^[A-Z0-9][A-Z0-9-]*$/'],
            'number_padding' => ['required', 'integer', 'min:1', 'max:8'],
            'number_yearly' => ['required', 'boolean'],
            'next_number' => ['nullable', 'integer', 'min:1', 'max:99999999'],
        ], ['number_prefix.regex' => __('Use only capital letters A to Z, digits and dashes.')]);
        $next = $data['next_number'] ?? null;
        unset($data['next_number']);

        $settings = DB::transaction(function () use ($request, $data, $next) {
            $settings = $this->own($request);
            $settings->fill([...$data, 'number_prefix' => $data['number_prefix'] ?? ''])->save();
            if ($next !== null) {
                $this->numbers->setNext($settings, $this->year($request), (int) $next);
            }

            return $settings;
        });

        return $this->present($request, $settings);
    }

    /** Only how new invoices look: a right of its own (finance_settings.templates). */
    public function updateLook(Request $request)
    {
        $settings = $this->own($request);
        $settings->fill($this->look($request))->save();

        return $this->present($request, $settings);
    }

    /** A sample invoice with a look that isn't saved yet. */
    public function preview(Request $request, InvoiceDocument $document, InvoiceCalculator $calculator)
    {
        $settings = $this->own($request)->fill($this->look($request));

        return ['html' => $document->sample($settings, $calculator)];
    }

    public function storeLogo(Request $request)
    {
        $request->validate(FinanceLogo::RULES);
        $settings = $this->own($request);
        $settings->forceFill(['logo_path' => $this->logos->store($settings->company_id, $request->file('logo'))])->save();

        return $this->present($request, $settings);
    }

    public function destroyLogo(Request $request)
    {
        $settings = $this->own($request);
        $settings->forceFill(['logo_path' => null])->save();

        return $this->present($request, $settings);
    }

    /** @return array<string, mixed> */
    private function look(Request $request): array
    {
        return $request->validate([
            'template_code' => ['required', Rule::exists('invoice_templates', 'code')->where('is_active', true)],
            'accent' => ['required', 'regex:/^#[0-9a-f]{6}$/i'],
            'language' => ['required', Rule::in(FinanceSetting::LANGUAGES)],
            'hidden_fields' => ['present', 'array'],
            'hidden_fields.*' => [Rule::in(FinanceSetting::FIELDS)],
        ]);
    }

    private function year(Request $request): int
    {
        return (int) substr($this->settings->today($request->user()), 0, 4);
    }

    private function own(Request $request): FinanceSetting
    {
        return $this->settings->for($this->settings->company($request->user()));
    }

    /** @return array<string, mixed> */
    private function present(Request $request, FinanceSetting $settings): array
    {
        $year = $this->year($request);

        return [
            ...$settings->toArray(),
            'logo' => $this->logos->dataUri($settings->logo_path),
            'next_number' => $this->numbers->next($settings, $year),
            'next_number_preview' => $this->numbers->preview($settings, $year),
            'templates' => InvoiceTemplate::query()->offered()->get(['code', 'name_en', 'name_km']),
            'fields' => FinanceSetting::FIELDS,
        ];
    }
}
