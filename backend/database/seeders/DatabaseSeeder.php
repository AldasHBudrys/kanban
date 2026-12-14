<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    // Nothing to seed: demo accounts are created on demand (POST /api/demo, App\Support\Demo).
    public function run(): void
    {
    }
}
