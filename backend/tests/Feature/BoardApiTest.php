<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Card;
use App\Models\Column;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BoardApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_lists_only_my_boards_oldest_first(): void
    {
        $me = User::factory()->create();
        $first = Board::factory()->for($me)->create(['name' => 'First']);
        $second = Board::factory()->for($me)->create(['name' => 'Second']);
        Board::factory()->create(['name' => 'Someone else']);

        Sanctum::actingAs($me);
        $this->getJson('/api/boards')->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.id', $first->id)
            ->assertJsonPath('1.id', $second->id);
    }

    public function test_creates_a_board_owned_by_me(): void
    {
        $me = User::factory()->create();
        Sanctum::actingAs($me);

        $this->postJson('/api/boards', ['name' => 'Groceries'])->assertCreated()->assertJsonPath('name', 'Groceries');
        $this->assertSame($me->id, Board::sole()->user_id);
    }

    public function test_create_rejects_empty_or_too_long_names(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/boards', ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->postJson('/api/boards', ['name' => str_repeat('a', 101)])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->assertSame(0, Board::count());
    }

    public function test_shows_and_renames_my_board(): void
    {
        $board = Board::factory()->create(['name' => 'Old']);
        Sanctum::actingAs($board->user);

        $this->getJson("/api/boards/{$board->id}")->assertOk()->assertJsonPath('name', 'Old');
        $this->patchJson("/api/boards/{$board->id}", ['name' => 'New'])->assertOk()->assertJsonPath('name', 'New');
        $this->assertSame('New', $board->fresh()->name);
    }

    public function test_deleting_a_board_also_deletes_its_columns_and_cards(): void
    {
        $board = Board::factory()->create();
        $board->columns()->create(['name' => 'Todo', 'position' => 1000])
            ->cards()->create(['title' => 'Buy milk', 'position' => 1000]);
        Sanctum::actingAs($board->user);

        $this->deleteJson("/api/boards/{$board->id}")->assertNoContent();
        $this->assertSame(0, Board::count());
        $this->assertSame(0, Column::count()); // removed by the database cascade, not by PHP
        $this->assertSame(0, Card::count());
    }

    public function test_user_b_cannot_see_rename_or_delete_user_as_board(): void
    {
        $boardOfA = Board::factory()->create(['name' => 'A private']);
        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/boards/{$boardOfA->id}")->assertForbidden();
        $this->patchJson("/api/boards/{$boardOfA->id}", ['name' => 'Hacked'])->assertForbidden();
        $this->deleteJson("/api/boards/{$boardOfA->id}")->assertForbidden();
        $this->getJson('/api/boards')->assertOk()->assertJsonCount(0);

        $this->assertSame('A private', $boardOfA->fresh()->name);
    }

    public function test_every_board_route_requires_login(): void
    {
        $board = Board::factory()->create();

        $this->getJson('/api/boards')->assertUnauthorized();
        $this->postJson('/api/boards', ['name' => 'x'])->assertUnauthorized();
        $this->getJson("/api/boards/{$board->id}")->assertUnauthorized();
        $this->patchJson("/api/boards/{$board->id}", ['name' => 'x'])->assertUnauthorized();
        $this->deleteJson("/api/boards/{$board->id}")->assertUnauthorized();
    }

    public function test_unknown_or_malformed_board_ids_are_404_not_500(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/boards/999999')->assertNotFound();
        $this->getJson('/api/boards/abc')->assertNotFound();
        $this->getJson('/api/boards/99999999999999999999')->assertNotFound(); // bigger than bigint
    }

    public function test_a_user_can_have_at_most_50_boards(): void
    {
        $me = User::factory()->create();
        $me->boards()->insert(array_fill(0, 49, ['user_id' => $me->id, 'name' => 'B']));
        Board::factory()->create(); // someone else's doesn't count

        Sanctum::actingAs($me);
        $this->postJson('/api/boards', ['name' => 'Number 50'])->assertCreated();
        $this->postJson('/api/boards', ['name' => 'Number 51'])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->assertSame(50, $me->boards()->count());
    }

    public function test_logged_in_requests_are_limited_per_user(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/me')->assertOk()->assertHeader('X-RateLimit-Limit', 120)->assertHeader('X-RateLimit-Remaining', 119);

        Sanctum::actingAs(User::factory()->create()); // another user has their own count
        $this->getJson('/api/me')->assertHeader('X-RateLimit-Remaining', 119);
    }
}
