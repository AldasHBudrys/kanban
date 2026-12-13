<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Collection;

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

    /**
     * The position for an item dropped directly above/left of $beforeId (null = at the end) in a list of $siblings
     * (the other items, sorted, without the moved one; the caller locks them). If there's no gap left, renumbers the
     * siblings 1000, 2000, ... leaving that slot free. Used by both card and column moves.
     */
    public static function place(Collection $siblings, ?int $beforeId): int
    {
        $index = $beforeId === null ? false : $siblings->search(fn ($item) => $item->id === $beforeId);
        $index = $index === false ? $siblings->count() : $index; // not found (moved away meanwhile) = end

        $position = self::between($siblings[$index - 1]->position ?? null, $siblings[$index]->position ?? null);
        if ($position !== null) {
            return $position;
        }
        foreach ($siblings as $i => $sibling) {
            $sibling->update(['position' => ($i < $index ? $i + 1 : $i + 2) * self::GAP]);
        }

        return ($index + 1) * self::GAP;
    }
}
