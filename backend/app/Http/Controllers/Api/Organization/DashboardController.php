<?php

namespace App\Http\Controllers\Api\Organization;

use App\Http\Controllers\Controller;
use App\Services\Organization\DashboardService;
use Illuminate\Http\Request;

/**
 * Everything the dashboard shows in one small response, counted in the
 * database (see DashboardService). Each section is only included when the
 * caller may see that data.
 */
class DashboardController extends Controller
{
    public function __construct(private readonly DashboardService $dashboard) {}

    public function summary(Request $request)
    {
        return $this->dashboard->summary($request->user());
    }
}
