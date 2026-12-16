<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Card;
use App\Models\Column;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ColumnCardApiTest extends TestCase
{
    use RefreshDatabase;

    private Board $board;

    protected function setUp(): void
    {
        parent::setUp();
        $this->board = Board::factory()->create();
    }

    private function column(int $position = 1000): Column
    {
        return $this->board->columns()->create(['name' => 'Todo', 'position' => $position]);
    }

    public function test_new_columns_go_to_the_end_and_can_be_renamed(): void
    {
        Sanctum::actingAs($this->board->user);

        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'Todo'])->assertCreated()->assertJsonPath('position', 1000);
        $id = $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'Done'])->assertJsonPath('position', 2000)->json('id');
        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors('name');

        $this->patchJson("/api/columns/{$id}", ['name' => 'Shipped', 'position' => 5])->assertOk()->assertJsonPath('name', 'Shipped')->assertJsonMissingPath('board');
        $this->assertSame(2000, Column::find($id)->position); // rename can't move a column
    }

    public function test_deleting_a_column_deletes_its_cards(): void
    {
        $column = $this->column();
        $column->cards()->create(['title' => 'A', 'position' => 1000]);
        Sanctum::actingAs($this->board->user);

        $this->deleteJson("/api/columns/{$column->id}")->assertNoContent();
        $this->assertSame(0, Column::count());
        $this->assertSame(0, Card::count());
    }

    public function test_new_cards_go_to_the_bottom_and_titles_are_validated(): void
    {
        $column = $this->column();
        Sanctum::actingAs($this->board->user);

        $this->postJson("/api/columns/{$column->id}/cards", ['title' => 'First'])->assertCreated()
            ->assertJsonPath('position', 1000)->assertJsonPath('description', null);
        $this->postJson("/api/columns/{$column->id}/cards", ['title' => 'Second', 'description' => 'Details'])->assertJsonPath('position', 2000);

        $this->postJson("/api/columns/{$column->id}/cards", ['title' => ''])->assertUnprocessable()->assertJsonValidationErrors('title');
        $this->postJson("/api/columns/{$column->id}/cards", ['title' => str_repeat('a', 201)])->assertUnprocessable()->assertJsonValidationErrors('title');
        $this->assertSame(2, Card::count());
    }

    public function test_card_edits_are_partial_and_description_can_be_cleared(): void
    {
        $card = $this->column()->cards()->create(['title' => 'Old', 'description' => 'Keep me', 'position' => 1000]);
        Sanctum::actingAs($this->board->user);

        $this->patchJson("/api/cards/{$card->id}", ['title' => 'New'])->assertOk()
            ->assertJsonPath('title', 'New')->assertJsonPath('description', 'Keep me')
            ->assertJsonMissingPath('column'); // only the card, not its column and board
        $this->patchJson("/api/cards/{$card->id}", ['description' => 'Changed'])->assertJsonPath('title', 'New')->assertJsonPath('description', 'Changed');
        $this->patchJson("/api/cards/{$card->id}", ['description' => null])->assertJsonPath('description', null);
        $this->patchJson("/api/cards/{$card->id}", ['title' => ''])->assertUnprocessable();
        $this->patchJson("/api/cards/{$card->id}", ['title' => 'Same', 'position' => 1])->assertOk();

        $this->assertSame(1000, $card->fresh()->position); // edit can't move a card
    }

    public function test_deletes_a_card(): void
    {
        $card = $this->column()->cards()->create(['title' => 'Bye', 'position' => 1000]);
        Sanctum::actingAs($this->board->user);

        $this->deleteJson("/api/cards/{$card->id}")->assertNoContent();
        $this->assertSame(0, Card::count());
    }

    public function test_board_returns_columns_and_cards_sorted_by_position(): void
    {
        $done = $this->column(2000);
        $todo = $this->column(1000);
        $todo->cards()->create(['title' => 'Second', 'position' => 3000]);
        $todo->cards()->create(['title' => 'First', 'position' => 500]);
        Sanctum::actingAs($this->board->user);

        $this->getJson("/api/boards/{$this->board->id}")->assertOk()
            ->assertJsonPath('columns.0.id', $todo->id)
            ->assertJsonPath('columns.1.id', $done->id)
            ->assertJsonPath('columns.0.cards.0.title', 'First')
            ->assertJsonPath('columns.0.cards.1.title', 'Second')
            ->assertJsonPath('columns.1.cards', []);
    }

    public function test_user_b_cannot_touch_columns_or_cards_on_user_as_board(): void
    {
        $column = $this->column();
        $card = $column->cards()->create(['title' => 'Private', 'position' => 1000]);
        Sanctum::actingAs(User::factory()->create());

        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'X'])->assertForbidden();
        $this->patchJson("/api/columns/{$column->id}", ['name' => 'X'])->assertForbidden();
        $this->deleteJson("/api/columns/{$column->id}")->assertForbidden();
        $this->postJson("/api/columns/{$column->id}/cards", ['title' => 'X'])->assertForbidden();
        $this->patchJson("/api/cards/{$card->id}", ['title' => 'X'])->assertForbidden();
        $this->deleteJson("/api/cards/{$card->id}")->assertForbidden();

        $this->assertSame(['Todo'], Column::pluck('name')->all());
        $this->assertSame(['Private'], Card::pluck('title')->all());
    }

    public function test_routes_require_login_and_bad_ids_are_404(): void
    {
        $column = $this->column();
        $card = $column->cards()->create(['title' => 'A', 'position' => 1000]);

        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'X'])->assertUnauthorized();
        $this->patchJson("/api/columns/{$column->id}", ['name' => 'X'])->assertUnauthorized();
        $this->deleteJson("/api/columns/{$column->id}")->assertUnauthorized();
        $this->postJson("/api/columns/{$column->id}/cards", ['title' => 'X'])->assertUnauthorized();
        $this->patchJson("/api/cards/{$card->id}", ['title' => 'X'])->assertUnauthorized();
        $this->deleteJson("/api/cards/{$card->id}")->assertUnauthorized();

        Sanctum::actingAs($this->board->user);
        $this->patchJson('/api/columns/abc', ['name' => 'X'])->assertNotFound();
        $this->patchJson('/api/cards/999999', ['title' => 'X'])->assertNotFound();
        $this->postJson('/api/columns/99999999999999999999/cards', ['title' => 'X'])->assertNotFound();
    }

    public function test_a_board_can_have_at_most_30_columns(): void
    {
        Sanctum::actingAs($this->board->user);
        Column::insert(array_fill(0, 29, ['board_id' => $this->board->id, 'name' => 'C', 'position' => 1000]));

        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'Number 30'])->assertCreated();
        $this->postJson("/api/boards/{$this->board->id}/columns", ['name' => 'Number 31'])->assertUnprocessable()->assertJsonValidationErrors('name');
    }

    public function test_a_board_can_have_at_most_500_cards_across_its_columns(): void
    {
        Sanctum::actingAs($this->board->user);
        [$a, $b] = [$this->column(), $this->column(2000)];
        Card::insert(array_fill(0, 499, ['column_id' => $a->id, 'title' => 'X', 'position' => 1000]));

        $this->postJson("/api/columns/{$b->id}/cards", ['title' => 'Number 500'])->assertCreated();
        $this->postJson("/api/columns/{$b->id}/cards", ['title' => 'Number 501'])->assertUnprocessable()->assertJsonValidationErrors('title');

        $other = Board::factory()->for($this->board->user)->create()->columns()->create(['name' => 'Todo', 'position' => 1000]);
        $this->postJson("/api/columns/{$other->id}/cards", ['title' => 'Other board'])->assertCreated(); // counted per board
    }
}
