<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BoardController;
use App\Http\Controllers\CardController;
use App\Http\Controllers\ColumnController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// Ids must be digits (max 18, fits bigint): /boards/abc is a 404 instead of a Postgres error (500).
Route::pattern('board', '[0-9]{1,18}');
Route::pattern('column', '[0-9]{1,18}');
Route::pattern('card', '[0-9]{1,18}');

// Health check: used by Render to know the app is up.
Route::get('/health', function () {
    DB::select('select 1'); // throws (→ 500) if the database is unreachable
    return ['status' => 'ok', 'db' => 'connected'];
});

// Limits are defined in AppServiceProvider (per email and per visitor IP, against password guessing and spam).
Route::middleware('throttle:auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});
Route::post('/demo', [AuthController::class, 'demo'])->middleware('throttle:demo');

// 120 requests a minute per logged-in user: far above normal use, stops a runaway script.
Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::apiResource('boards', BoardController::class);
    Route::post('/boards/{board}/columns', [ColumnController::class, 'store']);
    Route::patch('/columns/{column}', [ColumnController::class, 'update']);
    Route::patch('/columns/{column}/move', [ColumnController::class, 'move']);
    Route::delete('/columns/{column}', [ColumnController::class, 'destroy']);
    Route::post('/columns/{column}/cards', [CardController::class, 'store']);
    Route::patch('/cards/{card}', [CardController::class, 'update']);
    Route::patch('/cards/{card}/move', [CardController::class, 'move']);
    Route::delete('/cards/{card}', [CardController::class, 'destroy']);
});
