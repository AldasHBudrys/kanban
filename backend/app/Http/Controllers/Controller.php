<?php

namespace App\Http\Controllers;

use Illuminate\Validation\ValidationException;

abstract class Controller
{
    /**
     * Refuse (422) when there are already $max items, so one account can't fill the database.
     * shortcut: two creates at the same instant can end one over the limit; fine for a storage cap.
     */
    protected function checkLimit(int $count, int $max, string $field, string $message): void
    {
        if ($count >= $max) {
            throw ValidationException::withMessages([$field => $message]);
        }
    }
}
