<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\Column;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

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

        $column = $board->columns()->create($data + ['position' => $board->columns()->max('position') + 1000]);

        return response()->json($column, 201);
    }

    /** PATCH /api/columns/{column}: rename only (moving is PATCH /columns/{column}/move, step 7) */
    public function update(Request $request, Column $column)
    {
        Gate::authorize('update', $column->board);
        $column->update($request->validate(['name' => ['required', 'string', 'max:100']]));

        return $column->withoutRelations(); // the ownership check loaded its parents; don't send them back
    }

    /** DELETE /api/columns/{column}: its cards go with it (database cascade) */
    public function destroy(Column $column)
    {
        Gate::authorize('update', $column->board);
        $column->delete();

        return response()->noContent();
    }
}
