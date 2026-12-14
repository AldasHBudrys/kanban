<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * A known account for anyone trying the live demo (credentials are on the login page), with a sample board.
 * Safe on every deploy: the user is updated instead of duplicated, and the board is only created when the demo user has none.
 * Demo login calls welcomeBoard() too, so a visitor who deleted every board doesn't leave the next one an empty account.
 */
class DemoUserSeeder extends Seeder
{
    public const EMAIL = 'demo@kanban.test';

    public const PASSWORD = 'demo12345'; // demo-only account, never a real password

    private const WELCOME_BOARD = [
        'To do' => ['Click a card to edit its title and description', 'Add a card at the bottom of any column'],
        'In progress' => ['Click a column or board name to rename it'],
        'Done' => ['Create your own board from the Boards page', 'Log in as the demo user'],
    ];

    public function run(): void
    {
        self::welcomeBoard(User::updateOrCreate(['email' => self::EMAIL], ['name' => 'Demo User', 'password' => self::PASSWORD]));
    }

    /** Give the user the sample board, unless they already have a board. */
    public static function welcomeBoard(User $user): void
    {
        DB::transaction(function () use ($user) { // all or nothing: never a half-built board
            // Lock the user's row so two demo logins at the same moment can't both see "no boards" and both create one.
            User::whereKey($user->id)->lockForUpdate()->first();
            if ($user->boards()->exists()) {
                return;
            }
            $board = $user->boards()->create(['name' => 'Welcome board']);
            foreach (array_keys(self::WELCOME_BOARD) as $i => $name) {
                $column = $board->columns()->create(['name' => $name, 'position' => ($i + 1) * 1000]);
                foreach (self::WELCOME_BOARD[$name] as $j => $title) {
                    $column->cards()->create(['title' => $title, 'position' => ($j + 1) * 1000]);
                }
            }
        });
    }
}
