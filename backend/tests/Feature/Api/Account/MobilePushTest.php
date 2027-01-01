<?php

namespace Tests\Feature\Api\Account;

use App\Models\Company;
use App\Models\MobileDevice;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\User;
use App\Services\Company\CompanyProvisioner;
use App\Services\NotificationService;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** Push to the phone app: which phone belongs to whom, what is sent, and when a phone is forgotten. */
class MobilePushTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    private const PHONE = 'ExponentPushToken[phone-1]';

    private Company $company;

    private User $staff;

    private User $other;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);

        $this->company = app(CompanyProvisioner::class)->provision('Phone Co', 'Boss', 'boss@phone.test', 'password123');
        $this->staff = $this->createUserWithRole($this->company, 'employee', ['password' => 'password123']);
        $this->other = $this->createUserWithRole($this->company, 'employee');
    }

    private function expo(array $ticket = ['status' => 'ok', 'id' => 'receipt-1'], array $receipt = ['status' => 'ok']): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'exp.host/--/api/v2/push/send' => Http::response(['data' => [$ticket]]),
            'exp.host/--/api/v2/push/getReceipts' => Http::response(['data' => ['receipt-1' => $receipt]]),
        ]);
    }

    /** Signs in for real (a Sanctum token, as the app does) and registers the phone. Returns the token. */
    private function phoneOf(User $user, string $pushToken = self::PHONE): string
    {
        $token = $user->createToken('phone')->plainTextToken;
        $this->withSignIn($token)->postJson('/api/v1/push/devices', ['push_token' => $pushToken, 'platform' => 'android'])->assertNoContent();

        return $token;
    }

    private function withSignIn(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }

    public function test_an_alert_reaches_the_phone_without_its_private_details(): void
    {
        $this->expo();
        $this->phoneOf($this->staff);

        $alert = NotificationService::send($this->staff, 'request.leave_decided', 'Leave rejected', 'Sick leave. Remark: bring a doctor note', data: ['request_id' => 7, 'employee_id' => 3, 'employee_name' => 'Dara']);

        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/send')
            && $request[0]['to'] === self::PHONE
            && $request[0]['title'] === 'Leave rejected'
            && $request[0]['badge'] === 1
            && $request[0]['data'] === ['notification_id' => $alert->id, 'type' => 'request.leave_decided', 'request_id' => 7, 'employee_id' => 3]
            && ! str_contains($request->body(), 'doctor')
            && ! str_contains($request->body(), 'Dara'));
        $this->assertSame('delivered', NotificationDelivery::query()->where('channel', 'mobile_push')->sole()->status);
        $this->assertNotNull(MobileDevice::query()->sole()->last_used_at);
    }

    public function test_only_the_recipients_phone_is_sent_to(): void
    {
        $this->expo();
        $this->phoneOf($this->other);

        NotificationService::send($this->staff, 'test', 'Hello');

        Http::assertNothingSent();
        $this->assertSame(0, NotificationDelivery::query()->where('channel', 'mobile_push')->count());
    }

    public function test_a_shared_phone_belongs_to_whoever_signed_in_last(): void
    {
        $this->phoneOf($this->staff);
        $this->phoneOf($this->other);

        $this->assertSame($this->other->id, MobileDevice::query()->sole()->user_id);
    }

    public function test_signing_out_stops_alerts_on_that_phone_only(): void
    {
        $token = $this->phoneOf($this->staff);
        $this->phoneOf($this->staff, 'ExponentPushToken[phone-2]');

        $this->withSignIn($token)->postJson('/api/v1/auth/logout')->assertOk();

        $this->assertSame('ExponentPushToken[phone-2]', MobileDevice::query()->sole()->push_token);
    }

    public function test_changing_the_password_stops_alerts_on_the_phones_it_signs_out(): void
    {
        $this->phoneOf($this->staff, 'ExponentPushToken[lost]');
        $mine = $this->phoneOf($this->staff);

        $this->withSignIn($mine)->putJson('/api/v1/profile/password', [
            'current_password' => 'password123', 'password' => 'new-password-1', 'password_confirmation' => 'new-password-1',
        ])->assertOk();

        $this->assertSame(self::PHONE, MobileDevice::query()->sole()->push_token);
    }

    public function test_a_phone_the_app_was_removed_from_is_forgotten(): void
    {
        // Known straight away…
        $this->expo(ticket: ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]);
        $this->phoneOf($this->staff);
        NotificationService::send($this->staff, 'test', 'Hello');
        $this->assertSame(0, MobileDevice::query()->count());
    }

    public function test_a_phone_reported_gone_later_is_forgotten_too(): void
    {
        $this->expo(receipt: ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]);
        $this->phoneOf($this->staff);
        NotificationService::send($this->staff, 'test', 'Hello');
        $this->assertSame(0, MobileDevice::query()->count());
    }

    public function test_a_push_service_that_is_down_never_breaks_the_alert(): void
    {
        Http::preventStrayRequests();
        Http::fake(['exp.host/*' => Http::response('down', 503)]);
        $this->phoneOf($this->staff);

        NotificationService::send($this->staff, 'test', 'Hello');

        $this->assertSame(1, Notification::query()->withoutGlobalScopes()->where('title', 'Hello')->count());
        $this->assertSame('failed', NotificationDelivery::query()->where('channel', 'mobile_push')->sole()->status);
        $this->assertSame(1, MobileDevice::query()->count());
    }

    public function test_only_a_real_push_token_is_accepted_and_sign_in_is_needed(): void
    {
        $this->postJson('/api/v1/push/devices', ['push_token' => self::PHONE, 'platform' => 'ios'])->assertUnauthorized();
        $this->actingAs($this->staff)->postJson('/api/v1/push/devices', ['push_token' => 'https://evil.example', 'platform' => 'web'])
            ->assertJsonValidationErrors(['push_token', 'platform']);
    }
}
