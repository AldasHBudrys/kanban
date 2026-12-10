<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['title', 'description', 'position'])]
class Card extends Model
{
    public function column(): BelongsTo
    {
        return $this->belongsTo(Column::class);
    }
}
