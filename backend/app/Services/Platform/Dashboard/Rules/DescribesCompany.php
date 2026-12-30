<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\Company;

trait DescribesCompany
{
    /**
     * @param  array<string, mixed>  $facts
     * @return array<string, mixed>
     */
    private function item(?Company $company, array $facts = []): array
    {
        return ['company' => $company ? ['id' => $company->id, 'name' => $company->name, 'company_code' => $company->company_code] : null] + $facts;
    }
}
