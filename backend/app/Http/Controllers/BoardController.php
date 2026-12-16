<?php

namespace App\Http\Controllers;

use App\Models\Board;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class BoardController extends Controller
{
    /**
     * GET /api/boards: only the logged-in user's boards, oldest first.
     * Querying through $request->user()->boards() means other users' boards are never fetched, so no policy check is needed.
     * shortcut: no pagination (a user has a handful of boards); switch get() to paginate() if lists grow.
     */
    public function index(Request $request)
    {
        return $request->user()->boards()->orderBy('id')->get();
    }

    /** POST /api/boards */
    public function store(Request $request)
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:100']]);
        $this->checkLimit($request->user()->boards()->count(), 50, 'name', 'You can have at most 50 boards. Delete one first.');

        return response()->json($request->user()->boards()->create($data), 201);
    }

    /**
     * GET /api/boards/{board}: the board with its columns and their cards, each sorted by position.
     * load('columns.cards') is eager loading: 3 queries in total (board, columns, cards) however many columns there are,
     * instead of one extra cards query per column (the "N+1" problem).
     */
    public function show(Board $board)
    {
        Gate::authorize('view', $board);

        return $board->load('columns.cards');
    }

    /** PATCH /api/boards/{board}: rename */
    public function update(Request $request, Board $board)
    {
        Gate::authorize('update', $board);
        $board->update($request->validate(['name' => ['required', 'string', 'max:100']]));

        return $board;
    }

    /** DELETE /api/boards/{board}: columns and cards go with it (database cascade) */
    public function destroy(Board $board)
    {
        Gate::authorize('delete', $board);
        $board->delete();

        return response()->noContent();
    }
}
