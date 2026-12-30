<?php

namespace App\Services\Platform\Modules;

use App\Models\Module;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * The features a plan can include. The code is what the software checks, so it
 * never changes once created, and modules are not deleted: set one inactive.
 */
class ModuleCatalog
{
    /** @return array<int, array<string, mixed>> */
    public function all(): array
    {
        return Module::query()->withCount('plans')->orderBy('name')->get()
            ->map(fn (Module $module) => [
                'id' => $module->id,
                'name' => $module->name,
                'code' => $module->code,
                'description' => $module->description,
                'status' => $module->status,
                'plans_count' => (int) $module->getAttribute('plans_count'),
            ])
            ->all();
    }

    /** @param  array<string, mixed>  $data  validated by SaveModuleRequest */
    public function save(Module $module, array $data): void
    {
        DB::transaction(function () use ($module, $data) {
            $isNew = ! $module->exists;
            $fields = ['name', 'description', 'status'];
            $before = $isNew ? [] : $module->only($fields);

            $module->fill([
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'status' => $data['status'],
            ] + ($isNew ? ['code' => $data['code']] : []));

            if (! $module->isDirty()) {
                return;
            }

            $module->save();
            AuditLogger::record($isNew ? 'module.created' : 'module.updated', $module, $module->only([...$fields, 'code']), beforeData: $before);
        });
    }
}
