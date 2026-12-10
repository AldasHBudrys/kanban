<?php

use App\Http\Controllers\AuthController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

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
});
