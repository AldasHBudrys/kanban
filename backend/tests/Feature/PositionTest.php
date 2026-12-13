<?php

namespace Tests\Feature;

use App\Support\Position;
use PHPUnit\Framework\TestCase;

// Pure math, no database: extends PHPUnit's TestCase directly, so it runs even where DB tests are skipped.
class PositionTest extends TestCase
{
    public function test_empty_list_starts_at_1000(): void
    {
        $this->assertSame(1000, Position::between(null, null));
    }

    public function test_bottom_adds_a_gap(): void
    {
        $this->assertSame(4000, Position::between(3000, null));
    }

    public function test_top_halves_the_first_position(): void
    {
        $this->assertSame(500, Position::between(null, 1000));
        $this->assertSame(1, Position::between(null, 2));
    }

    public function test_between_takes_the_midpoint_rounded_down(): void
    {
        $this->assertSame(1500, Position::between(1000, 2000));
        $this->assertSame(1001, Position::between(1000, 1003));
    }

    public function test_no_gap_left_asks_for_a_rebalance(): void
    {
        $this->assertNull(Position::between(1000, 1001));
        $this->assertNull(Position::between(1000, 1000)); // equal positions (e.g. created at the same instant)
        $this->assertNull(Position::between(null, 1)); // nothing above 1 at the top
    }
}
