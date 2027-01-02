<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Services\Finance\FinanceLogo;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CustomerController extends Controller
{
    public function __construct(private FinanceLogo $logos) {}

    public function index()
    {
        return Customer::query()
            ->withCount(['invoices' => fn ($q) => $q->where('status', '!=', 'draft')])
            ->orderByRaw('coalesce(name_en, name_km)')->orderBy('id')->get()
            ->map(fn (Customer $customer) => $this->present($customer));
    }

    public function show(Customer $customer)
    {
        return [...$this->present($customer), 'logo' => $this->logos->dataUri($customer->logo_path)];
    }

    public function store(Request $request)
    {
        $customer = Customer::query()->create([...$this->validated($request), 'company_id' => $request->user()->company_id, 'created_by' => $request->user()->id]);

        return response()->json($this->present($customer->refresh()), 201);
    }

    public function update(Request $request, Customer $customer)
    {
        $customer->update($this->validated($request));

        return $this->present($customer);
    }

    /** Only one never billed. Otherwise it is switched off (is_active), so its invoices keep it. */
    public function destroy(Customer $customer)
    {
        if ($customer->invoices()->withoutGlobalScope('branch_access')->exists()) {
            throw ValidationException::withMessages(['customer' => [__('This customer has invoices, so it can\'t be deleted. Hide it instead.')]]);
        }
        $customer->delete();
        $this->logos->delete($customer->logo_path);

        return response()->noContent();
    }

    public function storeLogo(Request $request, Customer $customer)
    {
        $request->validate(FinanceLogo::RULES);
        $old = $customer->logo_path;
        $customer->forceFill(['logo_path' => $this->logos->store($customer->company_id, $request->file('logo'))])->save();
        $this->logos->delete($old);

        return $this->show($customer);
    }

    public function destroyLogo(Customer $customer)
    {
        $old = $customer->logo_path;
        $customer->forceFill(['logo_path' => null])->save();
        $this->logos->delete($old);

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kind' => ['required', Rule::in(Customer::KINDS)],
            'name_en' => ['nullable', 'required_without:name_km', 'string', 'max:255'],
            'name_km' => ['nullable', 'string', 'max:255'],
            'contact_en' => ['nullable', 'string', 'max:255'],
            'contact_km' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:255'],
            'address_en' => ['nullable', 'string', 'max:500'],
            'address_km' => ['nullable', 'string', 'max:500'],
            'vat_tin' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }

    /** @return array<string, mixed> */
    private function present(Customer $customer): array
    {
        return [...$customer->toArray(), 'has_logo' => $customer->logo_path !== null];
    }
}
