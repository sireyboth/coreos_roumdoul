<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/** When someone's birthday next falls — shared by the birthdays page and the dashboard. */
final class Birthdays
{
    /** Today or later. Feb 29 birthdays fall on Feb 28 in other years, as the alerts do. */
    public static function next(\DateTimeInterface $dateOfBirth, CarbonImmutable $today): CarbonImmutable
    {
        $month = (int) $dateOfBirth->format('n');
        $day = (int) $dateOfBirth->format('j');

        // setDate keeps $today's timezone, so the comparison below is like for like.
        $on = function (int $year) use ($today, $month, $day) {
            $leapDay = $month === 2 && $day === 29 && ! $today->setDate($year, 1, 1)->isLeapYear();

            return $today->setDate($year, $month, $leapDay ? 28 : $day);
        };

        $next = $on($today->year);

        return $next->lessThan($today) ? $on($today->year + 1) : $next;
    }
}
