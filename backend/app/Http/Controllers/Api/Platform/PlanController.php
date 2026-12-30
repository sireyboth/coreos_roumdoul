<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SavePlanRequest;
use App\Models\Plan;
use App\Services\Platform\Plans\PlanCatalog;

class PlanController extends Controller
{
    public function __construct(private readonly PlanCatalog $plans) {}

    public function index()
    {
        return response()->json(['data' => $this->plans->all(), 'modules' => $this->plans->modules()]);
    }

    public function store(SavePlanRequest $request)
    {
        $plan = $this->plans->save(new Plan, $request->validated());

        return response()->json($this->plans->present($plan), 201);
    }

    public function update(SavePlanRequest $request, Plan $plan)
    {
        return response()->json($this->plans->present($this->plans->save($plan, $request->validated())));
    }
}
