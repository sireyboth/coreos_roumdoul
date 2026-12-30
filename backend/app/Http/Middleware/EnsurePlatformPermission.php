<?php

namespace App\Http\Middleware;

use App\Models\PlatformAdmin;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** platform_permission:<code> — the platform counterpart of company_permission. */
class EnsurePlatformPermission
{
    public function handle(Request $request, Closure $next, string $code): Response
    {
        $admin = $request->user();

        abort_unless($admin instanceof PlatformAdmin && $admin->hasPermission($code), 403);

        return $next($request);
    }
}
