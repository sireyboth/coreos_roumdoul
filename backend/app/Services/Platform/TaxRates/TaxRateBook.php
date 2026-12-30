<?php

namespace App\Services\Platform\TaxRates;

use App\Models\StatutoryRate;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/**
 * Tax on salary and NSSF rates by the date they take effect. A change in the
 * law is a new entry: one already in force is never edited, so months paid
 * under it still match their rules.
 */
class TaxRateBook
{
    private const COUNTRY = 'KH';

    /** @return array<int, array<string, mixed>> */
    public function all(): array
    {
        $current = [];
        foreach (StatutoryRate::KINDS as $kind) {
            $current[] = StatutoryRate::inForce($kind, $this->today(), self::COUNTRY)?->id;
        }

        return StatutoryRate::query()
            ->where('country', self::COUNTRY)
            ->orderBy('kind')
            ->orderByDesc('effective_from')
            ->get()
            ->map(fn (StatutoryRate $rate) => [
                'id' => $rate->id,
                'kind' => $rate->kind,
                'effective_from' => $this->date($rate),
                'note' => $rate->note,
                'params' => $rate->params,
                'in_force' => in_array($rate->id, $current, true),
                'editable' => $this->isUpcoming($this->date($rate)),
            ])
            ->all();
    }

    /** @param  array<string, mixed>  $data  validated by SaveTaxRateRequest */
    public function save(StatutoryRate $rate, array $data): void
    {
        if ($rate->exists && ! ($this->isUpcoming($this->date($rate)) && $this->isUpcoming($data['effective_from']))) {
            throw ValidationException::withMessages([
                'effective_from' => [__('A rate already in force can\'t be changed. Add a new one from the date the change applies.')],
            ]);
        }

        $taken = StatutoryRate::query()
            ->where('country', self::COUNTRY)
            ->where('kind', $data['kind'])
            ->whereDate('effective_from', $data['effective_from'])
            ->when($rate->exists, fn ($query) => $query->whereKeyNot($rate->getKey()))
            ->exists();

        if ($taken) {
            throw ValidationException::withMessages(['effective_from' => [__('There is already a rate from this date.')]]);
        }

        $rate->fill([
            'country' => self::COUNTRY,
            'kind' => $data['kind'],
            'effective_from' => $data['effective_from'],
            'note' => $data['note'] ?? null,
            'params' => $data['kind'] === 'nssf' ? $this->nssf($data['params']) : $this->taxOnSalary($data['params']),
        ])->save();
    }

    /**
     * The shape StatutoryCalculator reads.
     *
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function taxOnSalary(array $params): array
    {
        $brackets = array_values($params['brackets']);
        $previous = 0;

        foreach ($brackets as $index => $bracket) {
            $upTo = $bracket['up_to'] ?? null;
            $last = $index === count($brackets) - 1;

            if ($last ? $upTo !== null : ($upTo === null || $upTo <= $previous)) {
                throw ValidationException::withMessages([
                    'params.brackets' => [__('Bracket limits must rise, and only the last bracket has no limit.')],
                ]);
            }
            $previous = $upTo;
        }

        return [
            'currency' => 'KHR',
            'brackets' => array_map(fn (array $bracket) => [
                'up_to' => isset($bracket['up_to']) ? $bracket['up_to'] + 0 : null,
                'rate' => $bracket['rate'] + 0,
            ], $brackets),
            'dependent_allowance' => $params['dependent_allowance'] + 0,
            'non_resident_rate' => $params['non_resident_rate'] + 0,
            'deduct_employee_nssf' => (bool) $params['deduct_employee_nssf'],
        ];
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function nssf(array $params): array
    {
        $shares = function (string $side) use ($params): array {
            foreach (array_keys($params[$side]) as $fund) {
                if (! preg_match('/^[a-z][a-z_]{0,31}$/', (string) $fund)) {
                    throw ValidationException::withMessages([
                        "params.{$side}" => [__('A fund name uses small letters and underscores only.')],
                    ]);
                }
            }

            return array_map(fn ($share) => $share + 0, $params[$side]);
        };

        return [
            'currency' => 'KHR',
            'wage_floor' => $params['wage_floor'] + 0,
            'wage_ceiling' => $params['wage_ceiling'] + 0,
            'employee' => $shares('employee'),
            'employer' => $shares('employer'),
        ];
    }

    private function date(StatutoryRate $rate): string
    {
        return Carbon::parse($rate->getAttribute('effective_from'))->format('Y-m-d');
    }

    private function isUpcoming(string $date): bool
    {
        return $date > $this->today();
    }

    /** The law's calendar, not the server's. */
    private function today(): string
    {
        return Carbon::now('Asia/Phnom_Penh')->format('Y-m-d');
    }
}
