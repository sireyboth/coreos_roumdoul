<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Services\Platform\Dashboard\Assistant;
use App\Services\Platform\Dashboard\Overview;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(private readonly Assistant $assistant) {}

    public function index(Request $request)
    {
        return response()->json(['data' => $this->assistant->for($request->user())]);
    }

    public function overview(Request $request, Overview $overview)
    {
        return response()->json($overview->for($request->user()));
    }
}
