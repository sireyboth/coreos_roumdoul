<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\SaveExchangeRateRequest;
use App\Models\TaxExchangeRate;
use App\Services\Platform\ExchangeRates\ExchangeRateBook;

class ExchangeRateController extends Controller
{
    public function __construct(private readonly ExchangeRateBook $book) {}

    public function index()
    {
        return response()->json(['data' => $this->book->all()]);
    }

    public function store(SaveExchangeRateRequest $request)
    {
        $this->book->save(new TaxExchangeRate, $request->validated());

        return response()->json(['data' => $this->book->all()], 201);
    }

    public function update(SaveExchangeRateRequest $request, TaxExchangeRate $rate)
    {
        $this->book->save($rate, $request->validated());

        return response()->json(['data' => $this->book->all()]);
    }

    public function destroy(TaxExchangeRate $rate)
    {
        $this->book->delete($rate);

        return response()->json(['data' => $this->book->all()]);
    }
}
