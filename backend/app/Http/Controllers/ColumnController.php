<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\Column;
use App\Support\Position;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

// A column belongs to whoever owns its board, so every check reuses BoardPolicy through $column->board.
class ColumnController extends Controller
{
    /**
     * POST /api/boards/{board}/columns: add at the right end (last position + 1000).
     * shortcut: two columns created at the same instant can share a position; ids break the tie. Fine for a single-user board.
     */
    public function store(Request $request, Board $board)
    {
        Gate::authorize('update', $board);
        $data = $request->validate(['name' => ['required', 'string', 'max:100']]);
        $this->checkLimit($board->columns()->count(), 30, 'name', 'A board can have at most 30 columns. Delete one first.');

        $column = $board->columns()->create($data + ['position' => $board->columns()->max('position') + 1000]);

        return response()->json($column, 201);
    }

    /** PATCH /api/columns/{column}: rename only (moving is PATCH /columns/{column}/move) */
    public function update(Request $request, Column $column)
    {
        Gate::authorize('update', $column->board);
        $column->update($request->validate(['name' => ['required', 'string', 'max:100']]));

        return $column->withoutRelations(); // the ownership check loaded its parents; don't send them back
    }

    /**
     * PATCH /api/columns/{column}/move { before_id }: put the column directly left of before_id (null = far right).
     * Same idea as moving a card, but a column never changes board.
     */
    public function move(Request $request, Column $column)
    {
        Gate::authorize('update', $column->board);
        $data = $request->validate([
            // present = the key must be sent (null is allowed), so an empty body is a mistake, not "move to the end"
            'before_id' => ['present', 'nullable', 'integer', Rule::notIn([$column->id]),
                Rule::exists('columns', 'id')->where('board_id', $column->board_id)],
        ]);
        $beforeId = isset($data['before_id']) ? (int) $data['before_id'] : null;

        DB::transaction(function () use ($column, $beforeId) {
            // Lock the board's other columns so two moves at once can't pick the same gap.
            $siblings = Column::where('board_id', $column->board_id)->whereKeyNot($column->id)
                ->orderBy('position')->orderBy('id')->lockForUpdate()->get(['id', 'position']);
            $column->update(['position' => Position::place($siblings, $beforeId)]);
        });

        return $column->withoutRelations();
    }

    /** DELETE /api/columns/{column}: its cards go with it (database cascade) */
    public function destroy(Column $column)
    {
        Gate::authorize('update', $column->board);
        $column->delete();

        return response()->noContent();
    }
}
