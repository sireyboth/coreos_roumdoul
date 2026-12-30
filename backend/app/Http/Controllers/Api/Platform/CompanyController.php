<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\CompanyIndexRequest;
use App\Models\Company;
use App\Services\Platform\Companies\CompanyDirectory;

class CompanyController extends Controller
{
    public function __construct(private readonly CompanyDirectory $companies) {}

    public function index(CompanyIndexRequest $request)
    {
        $data = $request->validated();

        return response()->json($this->companies->paginate($data['search'] ?? null, $data['status'] ?? null));
    }

    public function show(Company $company)
    {
        return response()->json($this->companies->detail($company));
    }
}
