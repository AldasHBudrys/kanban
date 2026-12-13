<?php

namespace App\Support;

/**
 * Gap-based ordering (see PLAN.md): items sit at 1000, 2000, 3000… so a move only changes the moved item's number.
 */
final class Position
{
    public const GAP = 1000;

    /**
     * The position for an item placed between two neighbours (null = no neighbour on that side).
     * Returns null when there's no whole number left between them: the caller must rebalance the list first.
     */
    public static function between(?int $prev, ?int $next): ?int
    {
        if ($next === null) {
            return ($prev ?? 0) + self::GAP; // bottom of the list, or 1000 in an empty one
        }
        $low = $prev ?? 0; // at the top, halve the first item's position
        $mid = intdiv($low + $next, 2);

        return $mid > $low ? $mid : null;
    }
}
