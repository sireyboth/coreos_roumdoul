<?php

namespace App\Services\Platform\Billing;

use App\Models\Company;
use App\Models\PlatformInvoice;
use App\Services\AuditLogger;
use App\Services\Platform\Plans\Money;
use App\Services\Platform\SearchTerm;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Invoices we have sent to companies. A record only: nothing is charged, and
 * an unpaid invoice does not block a company. An invoice is never edited or
 * deleted: a wrong one is voided and issued again.
 */
class InvoiceBook
{
    public const STATUSES = ['open', 'paid', 'void'];

    private const PER_PAGE = 25;

    /** "Today" for due dates: our team's day, not the server's. */
    public static function today(): string
    {
        return now('Asia/Phnom_Penh')->toDateString();
    }

    public function paginate(?string $search, ?string $status): LengthAwarePaginator
    {
        $like = SearchTerm::like($search);

        return PlatformInvoice::query()
            ->with('company')
            ->when($status, fn (Builder $query) => $query->where('status', $status))
            ->when($like, fn (Builder $query) => $query->where(fn (Builder $inner) => $inner
                ->whereRaw("lower(number) like ? escape '\\'", [$like])
                ->orWhereHas('company', fn (Builder $company) => $company
                    ->whereRaw("lower(name) like ? escape '\\'", [$like])
                    ->orWhereRaw("lower(coalesce(company_code, '')) like ? escape '\\'", [$like]))))
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->through(fn (PlatformInvoice $invoice) => $this->present($invoice));
    }

    /**
     * What is still owed to us, across all companies.
     *
     * @return array{open: string, overdue: string, currency: string}
     */
    public function totals(): array
    {
        $open = PlatformInvoice::query()->where('status', 'open');

        return [
            'open' => Money::fromCents((int) (clone $open)->sum('amount_cents')),
            'overdue' => Money::fromCents((int) $open->where('due_on', '<', self::today())->sum('amount_cents')),
            'currency' => 'USD',
        ];
    }

    /** @param  array<string, mixed>  $data  validated by IssueInvoiceRequest */
    public function issue(array $data, int $adminId): void
    {
        DB::transaction(function () use ($data, $adminId) {
            $company = Company::query()->findOrFail($data['company_id']);

            $invoice = PlatformInvoice::query()->create([
                'company_id' => $company->id,
                'amount_cents' => Money::toCents((string) $data['amount']),
                'currency' => 'USD',
                'period_start' => $data['period_start'] ?? null,
                'period_end' => $data['period_end'] ?? null,
                'due_on' => $data['due_on'],
                'status' => 'open',
                'note' => $data['note'] ?? null,
                'created_by_platform_admin_id' => $adminId,
            ]);
            $invoice->update(['number' => sprintf('INV-%06d', $invoice->id)]);

            $this->log('issued', $invoice, $company);
        });
    }

    public function markPaid(PlatformInvoice $invoice, string $paidOn, ?string $method): void
    {
        $this->close($invoice, 'paid', ['paid_on' => $paidOn, 'payment_method' => $method]);
    }

    public function void(PlatformInvoice $invoice, string $reason): void
    {
        $this->close($invoice, 'void', ['void_reason' => $reason]);
    }

    /**
     * Only an open invoice can be paid or voided, and only once.
     *
     * @param  array<string, mixed>  $changes
     */
    private function close(PlatformInvoice $invoice, string $status, array $changes): void
    {
        DB::transaction(function () use ($invoice, $status, $changes) {
            $locked = PlatformInvoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'open') {
                throw ValidationException::withMessages(['status' => [__('This invoice is already closed.')]]);
            }

            $locked->update(['status' => $status] + $changes);
            $this->log($status, $locked, $locked->company);
        });
    }

    private function log(string $action, PlatformInvoice $invoice, ?Company $company): void
    {
        // No subject: see PlatformInvoice. The number still names the row.
        AuditLogger::record("platform_invoice.{$action}", null, [
            'company' => $company?->name,
            'amount' => Money::fromCents($invoice->amount_cents),
            'currency' => $invoice->currency,
            'due_on' => $invoice->due_on,
            'paid_on' => $invoice->paid_on,
            'void_reason' => $invoice->void_reason,
        ])->forceFill(['subject_label' => $invoice->number])->save();
    }

    /** @return array<string, mixed> */
    private function present(PlatformInvoice $invoice): array
    {
        $company = $invoice->company;

        return [
            'id' => $invoice->id,
            'number' => $invoice->number,
            'company' => $company ? ['id' => $company->id, 'name' => $company->name, 'company_code' => $company->company_code] : null,
            'amount' => Money::fromCents($invoice->amount_cents),
            'currency' => $invoice->currency,
            'period_start' => $this->day($invoice->period_start),
            'period_end' => $this->day($invoice->period_end),
            'due_on' => $this->day($invoice->due_on),
            'status' => $invoice->status,
            'overdue' => $invoice->status === 'open' && $this->day($invoice->due_on) < self::today(),
            'paid_on' => $this->day($invoice->paid_on),
            'payment_method' => $invoice->payment_method,
            'void_reason' => $invoice->void_reason,
            'note' => $invoice->note,
        ];
    }

    private function day(?string $date): ?string
    {
        return $date === null ? null : substr($date, 0, 10);
    }
}
