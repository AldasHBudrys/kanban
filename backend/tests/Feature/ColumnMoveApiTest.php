<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Column;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ColumnMoveApiTest extends TestCase
{
    use RefreshDatabase;

    private Board $board;

    protected function setUp(): void
    {
        parent::setUp();
        $this->board = Board::factory()->create();
        Sanctum::actingAs($this->board->user);
    }

    /** Create columns on a board at the given positions. */
    private function columns(array $positions, ?Board $board = null): array
    {
        return array_map(fn ($p) => ($board ?? $this->board)->columns()->create(['name' => "Column at $p", 'position' => $p]), $positions);
    }

    /** Column ids of the board, left to right. */
    private function order(): array
    {
        return $this->board->columns()->pluck('id')->all();
    }

    private function move(Column $column, ?Column $before)
    {
        return $this->patchJson("/api/columns/{$column->id}/move", ['before_id' => $before?->id]);
    }

    public function test_moves_left_right_and_to_the_far_right(): void
    {
        [$a, $b, $c] = $this->columns([1000, 2000, 3000]);

        $this->move($c, $a)->assertOk()->assertJsonPath('position', 500)->assertJsonMissingPath('board');
        $this->move($a, $b)->assertJsonPath('position', 1250); // between C (500) and B (2000)
        $this->assertSame([$c->id, $a->id, $b->id], $this->order());
        $this->move($c, null)->assertJsonPath('position', 3000); // null = far right: last column (B, 2000) + 1000
        $this->assertSame([$a->id, $b->id, $c->id], $this->order());
    }

    public function test_rebalances_when_there_is_no_gap(): void
    {
        [$a, $b, $c] = $this->columns([1000, 1001, 2000]);

        $this->move($c, $b)->assertOk()->assertJsonPath('position', 2000);
        $this->assertSame([$a->id, $c->id, $b->id], $this->order());
        $this->assertSame([1000, 2000, 3000], $this->board->columns()->pluck('position')->all());
    }

    public function test_cannot_move_another_users_column(): void
    {
        [$a, $b] = $this->columns([1000, 2000]);
        Sanctum::actingAs(User::factory()->create());

        $this->move($b, $a)->assertForbidden();
        $this->assertSame(2000, $b->fresh()->position);
    }

    public function test_before_id_must_be_another_column_on_the_same_board(): void
    {
        [$a, $b] = $this->columns([1000, 2000]);
        [$elsewhere] = $this->columns([1000], Board::factory()->for($this->board->user)->create()); // even my own other board

        $this->move($a, $a)->assertUnprocessable()->assertJsonValidationErrors('before_id'); // itself
        $this->move($a, $elsewhere)->assertUnprocessable()->assertJsonValidationErrors('before_id');
        $this->patchJson("/api/columns/{$a->id}/move", ['before_id' => 999999])->assertUnprocessable();
        $this->patchJson("/api/columns/{$a->id}/move", [])->assertUnprocessable()->assertJsonValidationErrors('before_id'); // must be sent
        $this->assertSame(1000, $a->fresh()->position);
    }

    public function test_requires_login(): void
    {
        [$a] = $this->columns([1000]);
        $this->app['auth']->forgetGuards();
        $this->app['auth']->guard('sanctum')->forgetUser();

        $this->withHeader('Authorization', '')->patchJson("/api/columns/{$a->id}/move", ['before_id' => null])->assertUnauthorized();
    }
}
