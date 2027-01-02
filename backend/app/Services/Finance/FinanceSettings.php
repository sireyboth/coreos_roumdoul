<?php

namespace App\Services\Finance;

use App\Models\Company;
use App\Models\FinanceSetting;
use App\Models\InvoiceTemplate;
use App\Models\User;

/** A company's finance settings, with sensible values before it has saved any. */
class FinanceSettings
{
    /** The signed-in person's company; the routes already require an active one. */
    public function company(User $user): Company
    {
        $company = $user->company;
        abort_unless($company instanceof Company, 403);

        return $company;
    }

    /** Today's date where the company is, not where the server is. */
    public function today(User $user): string
    {
        return now($this->company($user)->timezone ?: config('app.timezone'))->toDateString();
    }

    public function for(Company $company): FinanceSetting
    {
        return FinanceSetting::query()->withoutGlobalScope('company')->where('company_id', $company->id)->first()
            ?? new FinanceSetting([
                'company_id' => $company->id,
                'name_en' => $company->display_name ?: $company->name,
                'phone' => $company->phone,
                'email' => $company->email,
                'default_currency' => in_array($company->default_currency, ['USD', 'KHR'], true) ? $company->default_currency : 'USD',
                'default_exchange_rate' => null,
                'vat_rate' => '10',
                'due_days' => 14,
                'number_prefix' => 'INV',
                'number_padding' => 4,
                'number_yearly' => true,
                'template_code' => 'classic',
                'accent' => '#4338ca',
                'language' => 'both',
                'hidden_fields' => [],
            ]);
    }

    /** The design for new invoices. One the platform has since withdrawn falls back to the first on offer. */
    public function template(FinanceSetting $settings): InvoiceTemplate
    {
        return InvoiceTemplate::query()->offered()->where('code', $settings->template_code)->first()
            ?? InvoiceTemplate::query()->offered()->first()
            ?? InvoiceTemplate::query()->where('code', 'classic')->firstOrFail();
    }
}
