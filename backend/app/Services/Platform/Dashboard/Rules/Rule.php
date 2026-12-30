<?php

namespace App\Services\Platform\Dashboard\Rules;

/** One thing the assistant watches for. */
interface Rule
{
    public function key(): string;

    /** Who may see it: the same permission as the page it points to. */
    public function permission(): string;

    /**
     * What needs attention now. Each item names its company (or null) and the
     * facts the screen shows with it.
     *
     * @return array<int, array<string, mixed>>
     */
    public function items(): array;
}
