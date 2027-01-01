<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One phone with the app installed that receives this person's alerts as push notifications. */
class MobileDevice extends Model
{
    protected $fillable = ['user_id', 'personal_access_token_id', 'push_token', 'platform', 'last_used_at'];

    protected $hidden = ['push_token'];

    protected function casts(): array
    {
        return ['last_used_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
