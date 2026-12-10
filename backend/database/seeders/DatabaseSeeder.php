<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    // Runs on every deploy (Dockerfile), so every part must be safe to repeat.
    public function run(): void
    {
        $this->call(DemoUserSeeder::class);
    }
}
