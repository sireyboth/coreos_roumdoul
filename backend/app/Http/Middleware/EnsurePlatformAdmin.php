<?php

namespace App\Http\Middleware;

use App\Models\PlatformAdmin;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Second lock behind auth:platform_api. A disabled admin's token is already refused there (AppServiceProvider). */
class EnsurePlatformAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $admin = $request->user();

        abort_unless($admin instanceof PlatformAdmin, 403);

        return $next($request);
    }
}
