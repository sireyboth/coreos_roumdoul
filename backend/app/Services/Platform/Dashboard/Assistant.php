<?php

namespace App\Services\Platform\Dashboard;

use App\Models\PlatformAdmin;
use App\Services\Platform\Dashboard\Rules\ActiveWithoutPlan;
use App\Services\Platform\Dashboard\Rules\AtPlanLimit;
use App\Services\Platform\Dashboard\Rules\ExpiredButActive;
use App\Services\Platform\Dashboard\Rules\MissingExchangeRate;
use App\Services\Platform\Dashboard\Rules\OverdueInvoices;
use App\Services\Platform\Dashboard\Rules\Rule;
use App\Services\Platform\Dashboard\Rules\TrialsEndingSoon;

/** The home page: what needs our team's attention. A new check is a new class in Rules. */
class Assistant
{
    /** @var array<int, class-string<Rule>> in the order they are shown */
    private const RULES = [
        TrialsEndingSoon::class,
        ExpiredButActive::class,
        ActiveWithoutPlan::class,
        AtPlanLimit::class,
        OverdueInvoices::class,
        MissingExchangeRate::class,
    ];

    /** A long list is cut; the total still says how many there are. */
    private const SHOWN = 10;

    /** @return array<int, array{key: string, total: int, items: array<int, array<string, mixed>>}> */
    public function for(PlatformAdmin $admin): array
    {
        $held = $admin->permissionCodes();
        $everything = in_array('*', $held, true); // a super-admin
        $findings = [];

        foreach (self::RULES as $class) {
            $rule = app($class);

            if (! $everything && ! in_array($rule->permission(), $held, true)) {
                continue;
            }

            $items = $rule->items();
            $findings[] = ['key' => $rule->key(), 'total' => count($items), 'items' => array_slice($items, 0, self::SHOWN)];
        }

        return $findings;
    }
}
