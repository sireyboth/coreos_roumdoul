<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\AuditLogIndexRequest;
use App\Models\AuditLog;
use App\Services\Platform\AuditLogs\AuditTrail;

class AuditLogController extends Controller
{
    public function __construct(private readonly AuditTrail $trail) {}

    public function index(AuditLogIndexRequest $request)
    {
        $data = $request->validated();

        return response()->json($this->trail->paginate($data['event'] ?? null, $data['company'] ?? null));
    }

    public function show(AuditLog $log)
    {
        return response()->json($this->trail->detail($log));
    }
}
