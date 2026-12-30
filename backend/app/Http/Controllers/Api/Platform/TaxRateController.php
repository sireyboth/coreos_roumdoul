<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SaveTaxRateRequest;
use App\Models\StatutoryRate;
use App\Services\Platform\TaxRates\TaxRateBook;

class TaxRateController extends Controller
{
    public function __construct(private readonly TaxRateBook $book) {}

    public function index()
    {
        return response()->json(['data' => $this->book->all()]);
    }

    public function store(SaveTaxRateRequest $request)
    {
        $this->book->save(new StatutoryRate, $request->validated());

        return response()->json(['data' => $this->book->all()], 201);
    }

    public function update(SaveTaxRateRequest $request, StatutoryRate $rate)
    {
        $this->book->save($rate, $request->validated());

        return response()->json(['data' => $this->book->all()]);
    }
}
