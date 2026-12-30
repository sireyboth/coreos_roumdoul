<?php

namespace App\Services\Platform;

/** What a person typed, ready for "lower(column) like ? escape '\'". */
class SearchTerm
{
    /** "%" and "_" typed by a person are text, not wildcards. */
    public static function like(?string $typed): ?string
    {
        return $typed === null || $typed === '' ? null : '%'.addcslashes(mb_strtolower($typed), '%_\\').'%';
    }
}
