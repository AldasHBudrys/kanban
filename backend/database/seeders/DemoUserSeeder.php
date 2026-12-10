<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/** A known account for anyone trying the live demo (credentials are on the login page). Safe on every deploy: updates instead of duplicating. */
class DemoUserSeeder extends Seeder
{
    public const EMAIL = 'demo@kanban.test';

    public const PASSWORD = 'demo12345'; // demo-only account, never a real password

    public function run(): void
    {
        User::updateOrCreate(['email' => self::EMAIL], ['name' => 'Demo User', 'password' => self::PASSWORD]);
    }
}
