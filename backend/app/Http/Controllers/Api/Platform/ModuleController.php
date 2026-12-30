<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SaveModuleRequest;
use App\Models\Module;
use App\Services\Platform\Modules\ModuleCatalog;

class ModuleController extends Controller
{
    public function __construct(private readonly ModuleCatalog $modules) {}

    public function index()
    {
        return response()->json(['data' => $this->modules->all()]);
    }

    public function store(SaveModuleRequest $request)
    {
        $this->modules->save(new Module, $request->validated());

        return response()->json(['data' => $this->modules->all()], 201);
    }

    public function update(SaveModuleRequest $request, Module $module)
    {
        $this->modules->save($module, $request->validated());

        return response()->json(['data' => $this->modules->all()]);
    }
}
