<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * The old shared demo account (demo@kanban.test) is replaced by one throwaway account per visitor (App\Support\Demo).
 * Remove it with everything visitors left on it. Runs once, on the next deploy.
 */
return new class extends Migration
{
    public function up(): void
    {
        $ids = User::where('email', 'demo@kanban.test')->pluck('id');
        PersonalAccessToken::where('tokenable_type', (new User)->getMorphClass())->whereIn('tokenable_id', $ids)->delete();
        User::whereIn('id', $ids)->delete(); // boards, columns and cards go by database cascade
    }

    public function down(): void
    {
        // Nothing to restore: the shared account and its content are gone on purpose.
    }
};
