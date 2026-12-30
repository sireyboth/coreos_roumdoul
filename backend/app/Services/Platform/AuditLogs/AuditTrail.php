<?php

namespace App\Services\Platform\AuditLogs;

use App\Models\AuditLog;
use App\Models\Company;
use App\Services\Platform\SearchTerm;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** What happened, across every company and the platform itself. Read only. */
class AuditTrail
{
    private const PER_PAGE = 25;

    /** Audit rows hold whole records, so anything that grants access is masked. */
    private const SECRET_KEY = '/password|token|secret|private_key|remember/i';

    public function paginate(?string $event, ?string $company): LengthAwarePaginator
    {
        $eventLike = SearchTerm::like($event);
        $companyLike = SearchTerm::like($company);

        return AuditLog::query()
            ->when($eventLike, fn (Builder $query) => $query->where(fn (Builder $inner) => $inner
                ->whereRaw("lower(event) like ? escape '\\'", [$eventLike])
                ->orWhereRaw("lower(coalesce(subject_label, '')) like ? escape '\\'", [$eventLike])))
            ->when($companyLike, fn (Builder $query) => $query->whereIn('company_id', Company::query()->withTrashed()
                ->select('id')
                ->where(fn (Builder $inner) => $inner
                    ->whereRaw("lower(name) like ? escape '\\'", [$companyLike])
                    ->orWhereRaw("lower(coalesce(company_code, '')) like ? escape '\\'", [$companyLike]))))
            ->with(['actor', 'company' => fn ($query) => $query->withTrashed()])
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->through(fn (AuditLog $log) => $this->summary($log));
    }

    /**
     * The newest entries, for the home page.
     *
     * @return array<int, array<string, mixed>>
     */
    public function recent(int $limit): array
    {
        return AuditLog::query()
            ->with(['actor', 'company' => fn ($query) => $query->withTrashed()])
            ->latest('id')
            ->limit($limit)
            ->get()
            ->map(fn (AuditLog $log) => $this->summary($log))
            ->all();
    }

    /** @return array<string, mixed> */
    public function detail(AuditLog $log): array
    {
        $log->load(['actor', 'company' => fn ($query) => $query->withTrashed()]);

        return $this->summary($log) + [
            'reason' => $log->reason,
            'before' => $this->mask($log->before_data),
            'after' => $this->mask($log->after_data),
            'request_id' => $log->request_id,
            'ip_address' => $log->ip_address,
        ];
    }

    /** @return array<string, mixed> */
    private function summary(AuditLog $log): array
    {
        $company = $log->getRelationValue('company');
        $actor = $log->getRelationValue('actor');

        return [
            'id' => $log->id,
            'at' => $log->created_at?->toIso8601String(),
            'event' => $log->event,
            'company' => $company ? ['id' => $company->id, 'name' => $company->name] : null,
            'actor' => $actor?->getAttribute('name'),
            'actor_is_platform' => $log->actor_type === 'App\\Models\\PlatformAdmin',
            'subject' => $log->subject_label,
            'subject_type' => $log->subject_type ? class_basename($log->subject_type) : null,
        ];
    }

    /**
     * @param  array<array-key, mixed>|null  $data
     * @return array<array-key, mixed>|null
     */
    private function mask(?array $data): ?array
    {
        if ($data === null) {
            return null;
        }

        foreach ($data as $key => $value) {
            if (preg_match(self::SECRET_KEY, (string) $key)) {
                $data[$key] = '••••';
            } elseif (is_array($value)) {
                $data[$key] = $this->mask($value);
            }
        }

        return $data;
    }
}
