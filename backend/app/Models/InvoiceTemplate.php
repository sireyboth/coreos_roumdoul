<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * An invoice design companies can choose. Platform-owned. The design is a view
 * per version (resources/views/invoices/v<version>/<code>.blade.php). To change
 * one, copy the folder to the next version, edit the copy and raise `version`:
 * invoices already issued keep being drawn by the version they were issued with.
 *
 * @property int $version
 */
class InvoiceTemplate extends Model
{
    protected $fillable = ['code', 'version', 'name_en', 'name_km', 'is_active', 'sort_order'];

    protected function casts(): array
    {
        return ['version' => 'integer', 'is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    public function scopeOffered(Builder $query): Builder
    {
        return $query->where('is_active', true)->orderBy('sort_order')->orderBy('id');
    }
}
