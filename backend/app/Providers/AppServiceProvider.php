<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Login/register: 6 tries a minute per email, whatever IP they come from (so guessing one account's password
        // stays slow even from many IPs), plus 30 a minute per visitor IP as a backstop.
        RateLimiter::for('auth', fn (Request $request) => [
            Limit::perMinute(6)->by('email:'.Str::lower(is_string($request->input('email')) ? $request->input('email') : '')),
            Limit::perMinute(30)->by('ip:'.self::visitorIp($request)),
        ]);
        RateLimiter::for('demo', fn (Request $request) => Limit::perMinute(10)->by('ip:'.self::visitorIp($request)));
    }

    /**
     * The visitor's IP as Render's proxy saw it: the LAST X-Forwarded-For entry. Earlier entries are whatever the client
     * sent, so $request->ip() (which, with every proxy trusted, reads the first one) can be faked.
     * shortcut: through Vercel's rewrite this is Vercel's IP, so all site visitors share the per-IP backstop; the
     * per-email limit still applies to each account. Fine at demo traffic; with real traffic, verify requests come from Vercel.
     */
    private static function visitorIp(Request $request): string
    {
        return trim(Str::afterLast((string) $request->header('X-Forwarded-For', $request->ip()), ','));
    }
}
