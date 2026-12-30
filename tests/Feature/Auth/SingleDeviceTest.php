<?php

namespace Tests\Feature\Auth;

use App\Http\Middleware\EnsureSingleDevice;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SingleDeviceTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, array<string, string>> cookies held by each simulated browser */
    private array $browsers = [];

    protected function setUp(): void
    {
        parent::setUp();
        // The login audit is written on the billing connection. Sharing one PDO lets it see this
        // test's uncommitted users instead of waiting for their row locks.
        DB::connection('billing')->setPdo(DB::connection()->getPdo())->setReadPdo(DB::connection()->getPdo());
    }

    /** @return array<string, array{?string, string}> */
    public static function portals(): array
    {
        return ['subscriber' => [null, '/login'], 'super admin' => ['super_admin', '/super-admin/login']];
    }

    #[DataProvider('portals')]
    public function test_a_new_login_signs_out_the_old_device(?string $role, string $loginUrl): void
    {
        $user = User::factory()->create(['platform_role' => $role]);
        $this->signIn('old', $user);
        $this->visit('old', '/settings/profile')->assertOk();

        $this->signIn('new', $user);

        $this->visit('old', '/settings/profile')->assertRedirect($loginUrl)->assertStatus(303)
            ->assertSessionHas('status', EnsureSingleDevice::MESSAGE);
        $this->visit('old', $loginUrl)->assertOk()
            ->assertInertia(fn ($page) => $page->where('status', EnsureSingleDevice::MESSAGE));
        $this->visit('new', '/settings/profile')->assertOk();
    }

    public function test_background_requests_from_the_old_device_are_refused_and_keep_the_message(): void
    {
        $user = User::factory()->create();
        $this->signIn('old', $user);
        $this->signIn('new', $user);

        $this->visit('old', '/settings/profile', ['Accept' => 'application/json'])->assertUnauthorized();
        $this->visit('old', '/settings/profile')->assertSessionHas('status', EnsureSingleDevice::MESSAGE);
    }

    public function test_remember_me_cannot_bring_the_old_device_back(): void
    {
        foreach ([true, false] as $newRemembers) {
            $user = User::factory()->create();
            $this->browsers = [];
            $this->signIn('old', $user, true);
            $this->signIn('new', $user, $newRemembers);
            // The old device's session has expired; only its "Remember me" cookie is left.
            unset($this->browsers['old'][config('session.cookie')]);

            $this->visit('old', '/settings/profile')->assertRedirect('/login');
            $this->visit('new', '/settings/profile')->assertOk();
        }
    }

    public function test_remember_me_still_works_on_the_current_device_after_the_old_one_is_signed_out(): void
    {
        $user = User::factory()->create();
        $this->signIn('old', $user, true);
        $this->signIn('new', $user, true);
        $this->visit('old', '/settings/profile')->assertRedirect('/login');
        $open = $this->browsers['new'];
        unset($this->browsers['new'][config('session.cookie')]);

        $this->visit('new', '/settings/profile')->assertOk();
        // A second request sent at the same time with the earlier session is the same device.
        $this->browsers['new'] = $open;
        $this->visit('new', '/settings/profile')->assertOk();
    }

    public function test_different_accounts_do_not_affect_each_other(): void
    {
        $this->signIn('one', User::factory()->create());
        $this->signIn('two', User::factory()->create());

        $this->visit('one', '/settings/profile')->assertOk();
        $this->visit('two', '/settings/profile')->assertOk();
    }

    public function test_the_device_key_is_never_sent_to_the_browser(): void
    {
        $this->signIn('one', User::factory()->create());

        $this->visit('one', '/settings/profile')->assertInertia(fn ($page) => $page->missing('auth.user.active_device_key'));
    }

    private function signIn(string $browser, User $user, bool $remember = false): void
    {
        $this->send($browser, 'POST', route('login.store'), [
            'email' => $user->email, 'password' => 'password', 'remember' => $remember,
            'portal' => $user->isSuperAdmin() ? 'super_admin' : 'subscriber',
        ])->assertRedirect()->assertSessionHasNoErrors();
    }

    /** @param array<string, string> $headers */
    private function visit(string $browser, string $url, array $headers = []): TestResponse
    {
        return $this->send($browser, 'GET', $url, [], $headers);
    }

    /**
     * Sends a request with only this browser's own cookies, from a clean in-memory state.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, string>  $headers
     */
    private function send(string $browser, string $method, string $url, array $data = [], array $headers = []): TestResponse
    {
        Auth::forgetGuards();
        $this->app['cookie']->flushQueuedCookies();
        $this->app['session']->driver()->flush();
        $this->app['session']->driver()->setId(null);
        $this->defaultCookies = $this->browsers[$browser] ?? [];
        $response = $this->call($method, $url, $data, $this->prepareCookiesForRequest(), [], $this->transformHeadersToServerVars($headers));
        foreach ($response->headers->getCookies() as $cookie) {
            $name = $cookie->getName();
            if ($cookie->isCleared()) {
                unset($this->browsers[$browser][$name]);
            } elseif ($name !== 'XSRF-TOKEN') {
                $this->browsers[$browser][$name] = $response->getCookie($name)->getValue();
            }
        }

        return $response;
    }
}
