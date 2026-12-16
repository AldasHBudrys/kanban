<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Card;
use App\Models\Column;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CardMoveApiTest extends TestCase
{
    use RefreshDatabase;

    private Board $board;

    private Column $todo;

    private Column $done;

    protected function setUp(): void
    {
        parent::setUp();
        $this->board = Board::factory()->create();
        $this->todo = $this->board->columns()->create(['name' => 'Todo', 'position' => 1000]);
        $this->done = $this->board->columns()->create(['name' => 'Done', 'position' => 2000]);
        Sanctum::actingAs($this->board->user);
    }

    /** Create cards A, B, C… in a column at the given positions. */
    private function cards(Column $column, array $positions): array
    {
        return array_map(fn ($p) => $column->cards()->create(['title' => "Card at $p", 'position' => $p]), $positions);
    }

    /** Card ids of a column in display order. */
    private function order(Column $column): array
    {
        return $column->cards()->pluck('id')->all();
    }

    private function move(Card $card, Column $to, ?Card $before = null)
    {
        return $this->patchJson("/api/cards/{$card->id}/move", ['column_id' => $to->id, 'before_id' => $before?->id]);
    }

    public function test_moves_within_a_column_between_two_cards(): void
    {
        [$a, $b, $c] = $this->cards($this->todo, [1000, 2000, 3000]);

        $this->move($c, $this->todo, $b)->assertOk()->assertJsonPath('position', 1500)->assertJsonPath('column_id', $this->todo->id);
        $this->assertSame([$a->id, $c->id, $b->id], $this->order($this->todo));
    }

    public function test_moves_to_the_top_and_to_the_bottom(): void
    {
        [$a, $b, $c] = $this->cards($this->todo, [1000, 2000, 3000]);

        $this->move($c, $this->todo, $a)->assertJsonPath('position', 500);
        $this->move($a, $this->todo)->assertJsonPath('position', 3000); // before_id null = bottom: last card (B, 2000) + 1000
        $this->assertSame([$c->id, $b->id, $a->id], $this->order($this->todo));
    }

    public function test_moves_to_another_column_and_into_an_empty_one(): void
    {
        [$a, $b] = $this->cards($this->todo, [1000, 2000]);

        $this->move($a, $this->done)->assertOk()->assertJsonPath('column_id', $this->done->id)->assertJsonPath('position', 1000);
        $this->move($b, $this->done, $a)->assertJsonPath('position', 500);
        $this->assertSame([], $this->order($this->todo));
        $this->assertSame([$b->id, $a->id], $this->order($this->done));
    }

    public function test_rebalances_the_column_when_there_is_no_gap(): void
    {
        [$a, $b] = $this->cards($this->todo, [1000, 1001]);
        [$c] = $this->cards($this->done, [1000]);

        $this->move($c, $this->todo, $b)->assertOk()->assertJsonPath('position', 2000);
        $this->assertSame([$a->id, $c->id, $b->id], $this->order($this->todo));
        $this->assertSame([1000, 2000, 3000], $this->todo->cards()->pluck('position')->all()); // renumbered with gaps again
    }

    public function test_cannot_move_another_users_card(): void
    {
        [$a] = $this->cards($this->todo, [1000]);
        Sanctum::actingAs(User::factory()->create());

        $this->move($a, $this->done)->assertForbidden();
        $this->assertSame($this->todo->id, $a->fresh()->column_id);
    }

    public function test_cannot_move_a_card_to_a_column_on_another_board(): void
    {
        [$a] = $this->cards($this->todo, [1000]);
        $otherBoard = Board::factory()->for($this->board->user)->create(); // even my own other board
        $elsewhere = $otherBoard->columns()->create(['name' => 'Elsewhere', 'position' => 1000]);

        $this->move($a, $elsewhere)->assertUnprocessable()->assertJsonValidationErrors('column_id');
        $this->assertSame($this->todo->id, $a->fresh()->column_id);
    }

    public function test_before_id_must_be_another_card_in_the_target_column(): void
    {
        [$a, $b] = $this->cards($this->todo, [1000, 2000]);
        [$c] = $this->cards($this->done, [1000]);

        $this->move($a, $this->todo, $a)->assertUnprocessable()->assertJsonValidationErrors('before_id'); // itself
        $this->move($a, $this->done, $b)->assertUnprocessable()->assertJsonValidationErrors('before_id'); // not in Done
        $this->patchJson("/api/cards/{$a->id}/move", ['column_id' => $this->todo->id, 'before_id' => 999999])->assertUnprocessable();
        $this->patchJson("/api/cards/{$a->id}/move", [])->assertUnprocessable()->assertJsonValidationErrors('column_id');
        $this->patchJson("/api/cards/{$a->id}/move", ['column_id' => $this->todo->id])->assertUnprocessable()->assertJsonValidationErrors('before_id'); // must be sent
        $this->assertSame(1000, $a->fresh()->position);
    }

    public function test_requires_login(): void
    {
        [$a] = $this->cards($this->todo, [1000]);
        $this->app['auth']->forgetGuards();
        $this->app['auth']->guard('sanctum')->forgetUser();

        $this->withHeader('Authorization', '')->patchJson("/api/cards/{$a->id}/move", ['column_id' => $this->done->id])->assertUnauthorized();
    }
}
