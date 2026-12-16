<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Card;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    private const NEW_USER = ['name' => 'Ada', 'email' => 'ada@example.test', 'password' => 'secret123', 'password_confirmation' => 'secret123'];

    public function test_register_returns_a_working_token_and_hashes_the_password(): void
    {
        $token = $this->postJson('/api/register', self::NEW_USER)
            ->assertCreated()
            ->assertJsonPath('user.email', 'ada@example.test')
            ->json('token');

        $this->withToken($token)->getJson('/api/me')->assertOk()->assertJsonPath('name', 'Ada');
        $this->assertNotSame('secret123', User::first()->password); // stored as a hash, never plain text
    }

    public function test_register_rejects_duplicate_email_and_mismatched_confirmation(): void
    {
        User::create(['name' => 'Old', 'email' => 'ada@example.test', 'password' => 'whatever1']);

        $this->postJson('/api/register', self::NEW_USER)->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/register', ['email' => 'new@example.test', 'password_confirmation' => 'different1'] + self::NEW_USER)
            ->assertUnprocessable()->assertJsonValidationErrors('password');
    }

    public function test_login_works_and_wrong_password_gets_a_generic_error(): void
    {
        User::create(['name' => 'Ada', 'email' => 'ada@example.test', 'password' => 'secret123']);

        $this->postJson('/api/login', ['email' => 'ada@example.test', 'password' => 'secret123'])->assertOk()->assertJsonStructure(['token', 'user']);

        $wrong = $this->postJson('/api/login', ['email' => 'ada@example.test', 'password' => 'nope12345'])->assertUnprocessable();
        $unknown = $this->postJson('/api/login', ['email' => 'ghost@example.test', 'password' => 'nope12345'])->assertUnprocessable();
        $this->assertSame($wrong->json('errors'), $unknown->json('errors')); // can't tell "no account" from "wrong password"
    }

    public function test_me_requires_a_token_and_logout_revokes_it(): void
    {
        $this->getJson('/api/me')->assertUnauthorized();

        $token = $this->postJson('/api/register', self::NEW_USER)->json('token');
        $this->withToken($token)->postJson('/api/logout')->assertNoContent();

        $this->app['auth']->forgetGuards(); // the test client caches the logged-in user between requests; real requests don't
        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
    }

    public function test_login_is_rate_limited_per_email_even_from_faked_ips(): void
    {
        for ($i = 0; $i < 6; $i++) {
            // A new made-up client IP every time: on Render that's the part of X-Forwarded-For the client controls.
            $this->withHeader('X-Forwarded-For', "10.0.0.$i")
                ->postJson('/api/login', ['email' => 'ada@example.test', 'password' => 'guess'.$i])->assertUnprocessable();
        }
        $this->withHeader('X-Forwarded-For', '10.0.0.99')
            ->postJson('/api/login', ['email' => 'ADA@example.test', 'password' => 'guess7'])->assertTooManyRequests(); // case doesn't help either
    }

    public function test_login_is_rate_limited_per_visitor_ip_ignoring_the_faked_part(): void
    {
        for ($i = 0; $i < 30; $i++) {
            // Different emails and faked first entries, but the same last entry (the IP Render's proxy saw).
            $this->withHeader('X-Forwarded-For', "10.0.0.$i, 203.0.113.7")
                ->postJson('/api/login', ['email' => "user$i@example.test", 'password' => 'guess'])->assertUnprocessable();
        }
        $this->withHeader('X-Forwarded-For', '10.9.9.9, 203.0.113.7')
            ->postJson('/api/login', ['email' => 'other@example.test', 'password' => 'guess'])->assertTooManyRequests();
        $this->withHeader('X-Forwarded-For', '203.0.113.8') // another visitor isn't affected
            ->postJson('/api/login', ['email' => 'other@example.test', 'password' => 'guess'])->assertUnprocessable();
    }

    public function test_demo_gives_every_visitor_their_own_account_with_a_sample_board(): void
    {
        $first = $this->postJson('/api/demo')->assertCreated()->assertJsonPath('user.name', 'Demo User');
        $second = $this->postJson('/api/demo')->assertCreated();

        $this->assertNotSame($first->json('user.id'), $second->json('user.id'));
        $this->assertSame(2, Board::where('name', 'Welcome board')->count());
        $this->assertSame(12, Card::count()); // 6 sample cards each

        $this->app['auth']->forgetGuards();
        $board = $this->withToken($first->json('token'))->getJson('/api/boards')->assertOk()->assertJsonCount(1)->json('0');
        $this->app['auth']->forgetGuards();
        $this->withToken($second->json('token'))->getJson("/api/boards/{$board['id']}")->assertForbidden(); // can't see each other's
    }

    public function test_demo_accounts_older_than_a_day_are_deleted_with_their_tokens_and_boards(): void
    {
        $this->postJson('/api/demo')->assertCreated();
        $real = User::factory()->create(['created_at' => now()->subWeek()]);
        $this->travel(25)->hours();

        $this->postJson('/api/demo')->assertCreated(); // the next demo start cleans up

        $this->assertSame(2, User::count()); // the real user and the new demo one
        $this->assertTrue($real->exists());
        $this->assertSame(1, Board::count());
        $this->assertSame(1, \Laravel\Sanctum\PersonalAccessToken::count());
    }

    public function test_demo_token_expires_with_the_account(): void
    {
        $token = $this->postJson('/api/demo')->json('token');
        $this->travel(25)->hours();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
    }

    public function test_register_refuses_the_demo_email_domain(): void
    {
        $this->postJson('/api/register', ['email' => 'demo-mine@Kanban.test'] + self::NEW_USER)
            ->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_demo_is_rate_limited(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/demo')->assertCreated();
        }
        $this->postJson('/api/demo')->assertTooManyRequests();
    }

    public function test_email_capitals_do_not_matter(): void
    {
        $this->postJson('/api/register', ['email' => 'Ada@Example.test'] + self::NEW_USER)->assertCreated()->assertJsonPath('user.email', 'ada@example.test');
        $this->postJson('/api/register', ['email' => 'ADA@example.test'] + self::NEW_USER)->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/login', ['email' => 'aDa@example.test', 'password' => 'secret123'])->assertOk();
        $this->postJson('/api/login', ['email' => ['not text'], 'password' => 'x'])->assertUnprocessable();
    }

    public function test_migration_lowercases_old_emails_but_leaves_clashing_ones(): void
    {
        foreach (['Old@example.test', 'Twin@example.test', 'twin@example.test'] as $email) {
            User::factory()->create(['email' => $email]);
        }
        (require database_path('migrations/2026_12_16_000000_lowercase_user_emails.php'))->up();
        $this->assertSame(['old@example.test', 'Twin@example.test', 'twin@example.test'], User::orderBy('id')->pluck('email')->all());
    }

    public function test_logging_in_deletes_expired_tokens_only(): void
    {
        $user = User::factory()->create(['password' => 'secret123']);
        $user->createToken('expired');
        $this->travel(6)->days();
        $user->createToken('still valid');
        $this->travel(2)->days();

        $this->postJson('/api/login', ['email' => $user->email, 'password' => 'secret123'])->assertOk();
        $this->assertSame(['still valid', 'web'], $user->tokens()->orderBy('id')->pluck('name')->all());
    }
}
