<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per phone with the app installed and notifications allowed.
        // (Browsers are in push_subscriptions: they need encryption keys, phones don't.)
        Schema::create('mobile_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // The sign-in this phone uses. When it ends (sign out, password changed,
            // expired), the row goes with it, so a signed-out phone gets no alerts.
            $table->foreignId('personal_access_token_id')->constrained()->cascadeOnDelete();
            $table->string('push_token')->unique();
            $table->string('platform', 10);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mobile_devices');
    }
};
