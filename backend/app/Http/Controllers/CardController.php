<?php

namespace App\Http\Controllers;

use App\Models\Card;
use App\Models\Column;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

// A card belongs to whoever owns its column's board, so every check reuses BoardPolicy.
class CardController extends Controller
{
    /**
     * POST /api/columns/{column}/cards: add at the bottom (last position + 1000).
     * shortcut: two cards created at the same instant can share a position; ids break the tie. Fine for a single-user board.
     */
    public function store(Request $request, Column $column)
    {
        Gate::authorize('update', $column->board);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:10000'],
        ]);

        $card = $column->cards()->create($data + ['position' => $column->cards()->max('position') + 1000]);

        return response()->json($card, 201);
    }

    /**
     * PATCH /api/cards/{card}: title and/or description ("sometimes" = only validated when sent).
     * Position is not accepted here; moving is PATCH /cards/{card}/move (step 6).
     */
    public function update(Request $request, Card $card)
    {
        Gate::authorize('update', $card->column->board);
        $card->update($request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],
        ]));

        return $card->withoutRelations(); // the ownership check loaded its parents; don't send them back
    }

    /** DELETE /api/cards/{card} */
    public function destroy(Card $card)
    {
        Gate::authorize('update', $card->column->board);
        $card->delete();

        return response()->noContent();
    }
}
