<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use App\Notifications\ConfirmEmailChange;
use App\Notifications\EmailChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class EmailChangeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    private function link(User $user, string $email): string
    {
        return URL::temporarySignedRoute('profile.email.confirm', now()->addMinutes(60), ['id' => $user->id, 'hash' => sha1($email)]);
    }

    private function requestChange(string $email, string $password = 'password')
    {
        return $this->from(route('profile.edit'))->put(route('profile.email.update'), ['email' => $email, 'email_password' => $password]);
    }

    public function test_email_changes_only_after_the_new_address_is_confirmed()
    {
        $user = User::factory()->create(['email' => 'old@example.com']);
        $this->actingAs($user);
        $this->requestChange('New@Example.com')->assertSessionHasNoErrors();
        $user->refresh();
        $this->assertSame(['old@example.com', 'new@example.com'], [$user->email, $user->pending_email]);
        $this->assertNotNull($user->email_verified_at);
        Notification::assertSentOnDemand(ConfirmEmailChange::class, fn ($n, $c, $to) => $to->routes['mail'] === 'new@example.com');

        $this->get($this->link($user, 'new@example.com'))->assertRedirect(route('profile.edit'))->assertSessionHas('status', 'email-changed');
        $user->refresh();
        $this->assertSame(['new@example.com', null], [$user->email, $user->pending_email]);
        $this->assertNotNull($user->email_verified_at);
        Notification::assertSentOnDemand(EmailChanged::class, fn ($n, $c, $to) => $to->routes['mail'] === 'old@example.com');
    }

    public function test_request_requires_the_password_and_a_free_different_address()
    {
        User::factory()->create(['email' => 'taken@example.com']);
        $user = User::factory()->create(['email' => 'old@example.com']);
        $this->actingAs($user);
        $this->requestChange('new@example.com', 'wrong')->assertSessionHasErrors('email_password');
        $this->requestChange('Taken@Example.com')->assertSessionHasErrors('email');
        $this->requestChange('old@example.com')->assertSessionHasErrors('email');
        $this->assertNull($user->refresh()->pending_email);
        Notification::assertNothingSent();
    }

    public function test_unsigned_foreign_superseded_and_cancelled_links_do_nothing()
    {
        $user = User::factory()->create(['email' => 'old@example.com']);
        $this->actingAs($user);
        $this->requestChange('first@example.com');
        $this->requestChange('second@example.com');
        $this->get(strtok($this->link($user, 'second@example.com'), '?'))->assertForbidden();
        $this->get($this->link($user, 'first@example.com'))->assertSessionHas('status', 'email-link-invalid');
        $this->delete(route('profile.email.destroy'));
        $this->get($this->link($user, 'second@example.com'))->assertSessionHas('status', 'email-link-invalid');
        $this->assertSame('old@example.com', $user->refresh()->email);

        $user->forceFill(['pending_email' => 'second@example.com'])->save();
        $this->actingAs(User::factory()->create())->get($this->link($user, 'second@example.com'))->assertSessionHas('status', 'email-link-invalid');
        $this->assertSame('old@example.com', $user->refresh()->email);
    }

    public function test_an_address_taken_before_confirmation_is_refused()
    {
        $user = User::factory()->create(['email' => 'old@example.com']);
        $this->actingAs($user);
        $this->requestChange('new@example.com');
        User::factory()->create(['email' => 'new@example.com']);
        $this->get($this->link($user, 'new@example.com'))->assertSessionHas('status', 'email-taken');
        $this->assertSame(['old@example.com', null], [$user->refresh()->email, $user->pending_email]);
    }
}
