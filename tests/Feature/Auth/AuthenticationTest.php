<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Fortify\Features;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_screen_can_be_rendered()
    {
        $response = $this->get(route('login'));

        $response->assertOk();
    }

    public function test_super_admin_login_has_its_own_design(): void
    {
        $this->get('/super-admin/login')->assertOk()->assertInertia(fn ($page) => $page
            ->component('auth/login')->where('portal', 'super_admin'));
    }

    public function test_super_admin_can_authenticate_from_admin_portal(): void
    {
        $user = User::factory()->create(['platform_role' => 'super_admin']);
        $this->post(route('login.store'), [
            'email' => $user->email, 'password' => 'password', 'portal' => 'super_admin',
        ])->assertRedirect('/super-admin')->assertSessionHas('auth.password_confirmed_at');
        $this->assertAuthenticatedAs($user);
    }

    public function test_subscriber_cannot_authenticate_from_admin_portal(): void
    {
        $user = User::factory()->create();
        $this->from('/super-admin/login')->post(route('login.store'), [
            'email' => $user->email, 'password' => 'password', 'portal' => 'super_admin',
        ])->assertRedirect('/super-admin/login')->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_users_can_authenticate_using_the_login_screen()
    {
        $user = User::factory()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect('/billing');
    }

    public function test_users_with_two_factor_enabled_are_redirected_to_two_factor_challenge()
    {
        $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

        Features::twoFactorAuthentication([
            'confirm' => true,
            'confirmPassword' => true,
        ]);

        $user = User::factory()->withTwoFactor()->create();

        $response = $this->post(route('login'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertRedirect(route('two-factor.login'));
        $response->assertSessionHas('login.id', $user->id);
        $this->assertGuest();
    }

    public function test_users_can_not_authenticate_with_invalid_password()
    {
        $user = User::factory()->create();

        $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $this->assertGuest();
    }

    public function test_users_can_logout()
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post(route('logout'));

        $response->assertRedirect(route('home'));

        $this->assertGuest();
    }

    public function test_users_are_rate_limited()
    {
        $user = User::factory()->create();

        RateLimiter::increment(md5('login'.implode('|', [$user->email, '127.0.0.1'])), amount: 5);

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $response->assertTooManyRequests();
    }
}
