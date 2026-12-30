<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SaveSubscriptionRequest;
use App\Http\Requests\Platform\SubscriptionIndexRequest;
use App\Models\Company;
use App\Services\Platform\Companies\CompanyDirectory;
use App\Services\Platform\Subscriptions\SubscriptionManager;
use Illuminate\Http\Request;

class SubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionManager $subscriptions) {}

    public function index(SubscriptionIndexRequest $request)
    {
        $data = $request->validated();

        return response()->json($this->subscriptions->paginate($data['search'] ?? null, $data['status'] ?? null));
    }

    public function companies(Request $request, CompanyDirectory $companies)
    {
        return response()->json($companies->find($request->string('search')->limit(100, '')->toString()));
    }

    public function show(Company $company)
    {
        return response()->json($this->subscriptions->forCompany($company));
    }

    public function update(SaveSubscriptionRequest $request, Company $company)
    {
        $this->subscriptions->save($company, $request->validated());

        return response()->json($this->subscriptions->forCompany($company));
    }
}
