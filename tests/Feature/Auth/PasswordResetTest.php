<?php

namespace Tests\Feature\Auth;

use App\Http\Responses\PasswordRecoveryLinkResponse;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Contracts\Auth\PasswordBroker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Laravel\Fortify\Features;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->skipUnlessFortifyHas(Features::resetPasswords());
    }

    public function test_reset_password_link_screen_can_be_rendered()
    {
        $response = $this->get(route('password.request'));

        $response->assertOk();
    }

    public function test_reset_password_link_can_be_requested()
    {
        Notification::fake();

        $user = User::factory()->create();

        $this->post(route('password.email'), ['email' => $user->email]);

        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_reset_password_screen_can_be_rendered()
    {
        Notification::fake();

        $user = User::factory()->create();

        $this->post(route('password.email'), ['email' => $user->email]);

        Notification::assertSentTo($user, ResetPassword::class, function ($notification) {
            $response = $this->get(route('password.reset', $notification->token));

            $response->assertOk();

            return true;
        });
    }

    public function test_password_can_be_reset_with_valid_token()
    {
        Notification::fake();

        $user = User::factory()->create();

        $this->post(route('password.email'), ['email' => $user->email]);

        Notification::assertSentTo($user, ResetPassword::class, function ($notification) use ($user) {
            $response = $this->post(route('password.update'), [
                'token' => $notification->token,
                'email' => $user->email,
                'password' => 'password',
                'password_confirmation' => 'password',
            ]);

            $response
                ->assertSessionHasNoErrors()
                ->assertRedirect(route('login'));

            return true;
        });
    }

    public function test_password_cannot_be_reset_with_invalid_token(): void
    {
        $user = User::factory()->create();

        $response = $this->post(route('password.update'), [
            'token' => 'invalid-token',
            'email' => $user->email,
            'password' => 'newpassword123',
            'password_confirmation' => 'newpassword123',
        ]);

        $response->assertSessionHasErrors('email');
    }

    public function test_valid_email_requests_have_identical_generic_responses_for_known_unknown_and_throttled_accounts(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        foreach ([$user->email, $user->email, 'unknown-recovery@example.test'] as $email) {
            $this->postJson(route('password.email'), ['email' => $email])
                ->assertOk()->assertExactJson(['message' => PasswordRecoveryLinkResponse::MESSAGE]);
        }
        Notification::assertSentToTimes($user, ResetPassword::class, 1);
        $this->postJson(route('password.email'), ['email' => 'not-an-email'])->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_recovery_requests_are_rate_limited_by_ip_for_unknown_addresses_too(): void
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.91'])
                ->postJson(route('password.email'), ['email' => "unknown-{$attempt}@example.test"])->assertOk();
        }
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.91'])
            ->postJson(route('password.email'), ['email' => 'unknown-next@example.test'])->assertTooManyRequests();
    }

    public function test_reset_tokens_expire_and_cannot_be_reused(): void
    {
        $user = User::factory()->create();
        $token = Password::broker()->createToken($user);
        $data = ['token' => $token, 'email' => $user->email, 'password' => 'newpassword123', 'password_confirmation' => 'newpassword123'];
        $this->post(route('password.update'), $data)->assertSessionHasNoErrors()->assertRedirect(route('login'));
        $this->post(route('password.update'), $data)->assertSessionHasErrors('email');
        $token = Password::broker()->createToken($user);
        DB::table('password_reset_tokens')->where('email', $user->email)->update(['created_at' => now()->subMinutes(config('auth.passwords.users.expire') + 1)]);
        $this->post(route('password.update'), [...$data, 'token' => $token])->assertSessionHasErrors('email');
    }

    public function test_recovery_login_destination_preserves_the_selected_portal(): void
    {
        $this->get('/forgot-password?portal=super_admin')->assertInertia(fn ($page) => $page->where('loginUrl', '/super-admin/login'));
        $this->get('/reset-password/example-token')->assertInertia(fn ($page) => $page->where('loginUrl', '/super-admin/login'));
        $this->get('/forgot-password?portal=subscriber')->assertInertia(fn ($page) => $page->where('loginUrl', '/login'));
    }

    public function test_delivery_failures_keep_the_same_generic_response_without_logging_reset_credentials(): void
    {
        $broker = \Mockery::mock(PasswordBroker::class);
        $broker->shouldReceive('sendResetLink')->once()->andThrow(new \RuntimeException('Private delivery details must not be exposed.'));
        Password::shouldReceive('broker')->andReturn($broker);
        Log::spy();
        $this->postJson(route('password.email'), ['email' => 'delivery@example.test'])
            ->assertOk()->assertExactJson(['message' => PasswordRecoveryLinkResponse::MESSAGE]);
        Log::shouldHaveReceived('warning')->once()->with('Password recovery delivery failed.', ['exception_type' => \RuntimeException::class]);
    }
}
