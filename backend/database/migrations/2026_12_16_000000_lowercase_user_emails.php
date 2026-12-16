<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Login now looks emails up in lowercase, so existing ones must be stored that way or their owners couldn't log in.
 * Two accounts differing only in capitals are left alone: lowercasing both would break the unique index and the deploy.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('
            update users set email = lower(email)
            where email <> lower(email)
              and not exists (select 1 from users other where other.id <> users.id and lower(other.email) = lower(users.email))
        ');
    }

    public function down(): void
    {
        // The original capitals aren't kept; lowercase addresses work the same.
    }
};
