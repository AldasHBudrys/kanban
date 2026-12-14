<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * "Use demo account": every visitor gets their own throwaway account with a sample board, so nobody sees what an earlier
 * visitor did to a shared one. Accounts are deleted a day later (lazily, on the next demo start: Render's free tier runs
 * no scheduler).
 */
final class Demo
{
    public const LIFETIME_HOURS = 24;

    // Upper bound on live demo accounts, so a script can't fill the database through this endpoint.
    public const MAX_ACCOUNTS = 1000;

    private const WELCOME_BOARD = [
        'To do' => ['Click a card to edit its title and description', 'Add a card at the bottom of any column'],
        'In progress' => ['Click a column or board name to rename it', 'Drag a column by its ⋮⋮ handle'],
        'Done' => ['Create your own board from the Boards page', 'Drag a card to another column'],
    ];

    /** A new demo account with the sample board, or null when there are too many live demo accounts already. */
    public static function create(): ?User
    {
        self::prune();
        if (self::accounts()->count() >= self::MAX_ACCOUNTS) {
            return null;
        }

        return DB::transaction(function () { // all or nothing: never a half-built board
            $user = User::create([
                'name' => 'Demo User',
                'email' => 'demo-'.Str::lower(Str::random(16)).'@kanban.test',
                'password' => Str::password(32), // never shown or used: the demo logs in with the token it gets back
            ]);
            $board = $user->boards()->create(['name' => 'Welcome board']);
            foreach (array_keys(self::WELCOME_BOARD) as $i => $name) {
                $column = $board->columns()->create(['name' => $name, 'position' => ($i + 1) * Position::GAP]);
                foreach (self::WELCOME_BOARD[$name] as $j => $title) {
                    $column->cards()->create(['title' => $title, 'position' => ($j + 1) * Position::GAP]);
                }
            }

            return $user;
        });
    }

    /** Delete demo accounts older than LIFETIME_HOURS, with their tokens (boards, columns and cards go by database cascade). */
    public static function prune(): void
    {
        $old = self::accounts()->where('created_at', '<', now()->subHours(self::LIFETIME_HOURS))->pluck('id');
        if ($old->isEmpty()) {
            return;
        }
        // Tokens point at their user by type + id, without a foreign key, so they don't cascade by themselves.
        PersonalAccessToken::where('tokenable_type', (new User)->getMorphClass())->whereIn('tokenable_id', $old)->delete();
        User::whereIn('id', $old)->delete();
    }

    /** Demo accounts are recognised by their address; register refuses @kanban.test, so real users can't collide. */
    private static function accounts(): Builder
    {
        return User::where('email', 'like', 'demo-%@kanban.test');
    }
}
