<?php

namespace App\Http\Controllers;

use App\Models\Card;
use App\Models\Column;
use App\Support\Position;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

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

    /**
     * PATCH /api/cards/{card}/move { column_id, before_id }: put the card in column_id, directly above before_id
     * (null = at the bottom). The server looks up the card above itself, so the client can't send contradicting hints
     * or made-up position numbers.
     */
    public function move(Request $request, Card $card)
    {
        $board = $card->column->board;
        Gate::authorize('update', $board);
        $data = $request->validate([
            // exists(...)->where(...) does two checks in one: the column is on this card's board,
            'column_id' => ['required', 'integer', Rule::exists('columns', 'id')->where('board_id', $board->id)],
            // and before_id is a card in that column (and not the card being moved).
            'before_id' => ['nullable', 'integer', Rule::notIn([$card->id]),
                Rule::exists('cards', 'id')->where('column_id', $request->integer('column_id'))],
        ]);
        $columnId = (int) $data['column_id'];
        $beforeId = isset($data['before_id']) ? (int) $data['before_id'] : null;

        DB::transaction(function () use ($card, $columnId, $beforeId) {
            // Lock the target column's cards so two moves into the same column can't interleave.
            $siblings = Card::where('column_id', $columnId)->whereKeyNot($card->id)
                ->orderBy('position')->orderBy('id')->lockForUpdate()->get(['id', 'position']);
            $index = $beforeId === null ? false : $siblings->search(fn (Card $c) => $c->id === $beforeId);
            $index = $index === false ? $siblings->count() : $index; // not found (moved away meanwhile) = bottom

            $position = Position::between($siblings[$index - 1]->position ?? null, $siblings[$index]->position ?? null);
            if ($position === null) {
                // No gap left: renumber the column 1000, 2000, … leaving the slot at $index free for this card.
                foreach ($siblings as $i => $sibling) {
                    $sibling->update(['position' => ($i < $index ? $i + 1 : $i + 2) * Position::GAP]);
                }
                $position = ($index + 1) * Position::GAP;
            }

            $card->column_id = $columnId; // set directly: column_id is deliberately not mass-assignable
            $card->position = $position;
            $card->save();
        });

        return $card->withoutRelations();
    }
}
