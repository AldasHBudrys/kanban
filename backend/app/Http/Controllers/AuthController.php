<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Demo;
use DateTimeInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Token auth with Sanctum: register/login return a plain-text token once; the DB only stores its hash.
 * The frontend sends it back as "Authorization: Bearer <token>".
 */
class AuthController extends Controller
{
    /** POST /api/register */
    public function register(Request $request)
    {
        $this->lowercaseEmail($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            // @kanban.test is reserved for demo accounts (they're deleted after a day).
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users', 'not_regex:/@kanban\.test$/i'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);
        $user = User::create($data); // the User model's 'hashed' cast hashes the password

        return response()->json($this->session($user), 201);
    }

    /** POST /api/login */
    public function login(Request $request)
    {
        $this->lowercaseEmail($request);
        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);
        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            // Same message for "no such email" and "wrong password", so it doesn't reveal which emails have accounts.
            throw ValidationException::withMessages(['email' => 'These credentials do not match our records.']);
        }

        return $this->session($user);
    }

    /** POST /api/demo: a throwaway account with a sample board, logged in for LIFETIME_HOURS (see App\Support\Demo). */
    public function demo()
    {
        $user = Demo::create();
        abort_if($user === null, 503, 'The demo is busy right now. Try again later.');

        return response()->json($this->session($user, now()->addHours(Demo::LIFETIME_HOURS)), 201);
    }

    /** POST /api/logout: revokes only the token used for this request (other devices stay logged in). */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    /** GET /api/me */
    public function me(Request $request)
    {
        return $request->user()->only('id', 'name', 'email');
    }

    /** Ada@x.com and ada@x.com are the same person: emails are stored and looked up in lowercase. */
    private function lowercaseEmail(Request $request): void
    {
        if (is_string($request->input('email'))) { // anything else is left for validation to refuse
            $request->merge(['email' => Str::lower($request->input('email'))]);
        }
    }

    private function session(User $user, ?DateTimeInterface $expiresAt = null): array
    {
        // Delete everyone's expired tokens here, since Render's free tier runs no scheduler. (Sanctum's own prune command
        // can't be called from a web request: it's only registered on the command line.)
        PersonalAccessToken::where('expires_at', '<', now())
            ->orWhere('created_at', '<', now()->subMinutes(config('sanctum.expiration')))->delete();

        return [
            'token' => $user->createToken('web', ['*'], $expiresAt)->plainTextToken, // null = the default 7 days
            'user' => $user->only('id', 'name', 'email'),
        ];
    }
}
