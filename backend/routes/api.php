<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BoardController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// Ids must be digits (max 18, fits bigint): /boards/abc is a 404 instead of a Postgres error (500).
Route::pattern('board', '[0-9]{1,18}');

// Health check: used by Render to know the app is up.
Route::get('/health', function () {
    DB::select('select 1'); // throws (→ 500) if the database is unreachable
    return ['status' => 'ok', 'db' => 'connected'];
});

// 6 attempts per minute per IP, against password guessing.
Route::middleware('throttle:6,1')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::apiResource('boards', BoardController::class);
});
