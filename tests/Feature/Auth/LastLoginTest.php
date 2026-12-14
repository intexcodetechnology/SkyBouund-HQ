<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LastLoginTest extends TestCase
{
    use RefreshDatabase;

    public function test_successful_login_records_the_time_for_each_portal(): void
    {
        $this->travelTo(now()->startOfSecond());

        foreach (['subscriber', 'super_admin'] as $portal) {
            $user = User::factory()->create([
                'platform_role' => $portal === 'super_admin' ? 'super_admin' : null,
            ]);

            $this->post(route('login.store'), [
                'email' => $user->email,
                'password' => 'password',
                'portal' => $portal,
            ])->assertRedirect();

            $this->assertAuthenticatedAs($user);
            $this->assertTrue($user->fresh()->last_login_at->equalTo(now()));
            $this->post(route('logout'));
        }
    }

    public function test_failed_login_preserves_the_last_successful_login(): void
    {
        $previousLogin = now()->subDay()->startOfSecond();
        $user = User::factory()->create(['last_login_at' => $previousLogin]);

        $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'incorrect-password',
        ])->assertSessionHasErrors('email');

        $this->assertGuest();
        $this->assertTrue($user->fresh()->last_login_at->equalTo($previousLogin));
    }
}
