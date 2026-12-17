<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_page_is_displayed()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->get(route('profile.edit'));

        $response->assertOk();
    }

    public function test_profile_information_can_be_updated()
    {
        $user = User::factory()->create();
        $details = ['name' => 'Test User', 'job_title' => 'Sales Manager', 'department' => 'Sales', 'phone' => '+60 12-345 6789', 'location' => 'Kuala Lumpur'];

        $this->actingAs($user)->patch(route('profile.update'), $details)
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('profile.edit'));
        $this->assertSame($details, $user->refresh()->only(array_keys($details)));

        $this->patch(route('profile.update'), ['name' => 'Test User', 'job_title' => ''])->assertSessionHasNoErrors();
        $this->assertNull($user->refresh()->job_title);
        $this->assertSame('Sales', $user->department);
    }

    public function test_profile_update_cannot_change_the_email_or_role()
    {
        $user = User::factory()->create();
        $email = $user->email;

        $this->actingAs($user)->patch(route('profile.update'), ['name' => 'Test User', 'email' => 'other@example.com', 'platform_role' => 'super_admin', 'phone' => null]);

        $user->refresh();
        $this->assertSame($email, $user->email);
        $this->assertNotNull($user->email_verified_at);
        $this->assertFalse($user->isSuperAdmin());
    }

    public function test_invalid_phone_is_rejected()
    {
        $this->actingAs(User::factory()->create())
            ->patch(route('profile.update'), ['name' => 'Test User', 'phone' => 'call me'])
            ->assertSessionHasErrors('phone');
    }

    public function test_user_can_delete_their_account()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->delete(route('profile.destroy'), [
                'password' => 'password',
            ]);

        $response
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('home'));

        $this->assertGuest();
        $this->assertNull($user->fresh());
    }

    public function test_correct_password_must_be_provided_to_delete_account()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('profile.destroy'), [
                'password' => 'wrong-password',
            ]);

        $response
            ->assertSessionHasErrors('password')
            ->assertRedirect(route('profile.edit'));

        $this->assertNotNull($user->fresh());
    }
}
