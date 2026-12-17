<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AvatarTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    public function test_photo_can_be_uploaded_viewed_and_replaced()
    {
        $user = User::factory()->create();
        $this->actingAs($user)->post(route('profile.avatar.update'), ['photo' => UploadedFile::fake()->image('me.jpg', 300, 300)])
            ->assertSessionHasNoErrors()->assertRedirect(route('profile.edit'));
        $first = $user->refresh()->avatar_path;
        Storage::disk('local')->assertExists($first);
        $this->assertStringStartsWith('/settings/profile/avatar?v=', $user->avatar);
        $this->assertArrayNotHasKey('avatar_path', $user->toArray());
        $this->get(route('profile.avatar.show'))->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->post(route('profile.avatar.update'), ['photo' => UploadedFile::fake()->image('new.png')])->assertSessionHasNoErrors();
        Storage::disk('local')->assertMissing($first);
        Storage::disk('local')->assertExists($user->refresh()->avatar_path);
    }

    public function test_a_user_never_receives_another_users_photo()
    {
        $this->actingAs(User::factory()->create())->post(route('profile.avatar.update'), ['photo' => UploadedFile::fake()->image('me.jpg')]);
        $this->actingAs(User::factory()->create())->get(route('profile.avatar.show'))->assertNotFound();
    }

    public function test_choosing_an_avatar_removes_the_photo_and_it_can_be_cleared()
    {
        $user = User::factory()->create();
        $this->actingAs($user)->post(route('profile.avatar.update'), ['photo' => UploadedFile::fake()->image('me.jpg')]);
        $path = $user->refresh()->avatar_path;
        $this->post(route('profile.avatar.update'), ['preset' => 'person-1'])->assertSessionHasNoErrors();
        Storage::disk('local')->assertMissing($path);
        $this->assertSame('/avatars/person-1.svg', $user->refresh()->avatar);
        $this->delete(route('profile.avatar.destroy'))->assertRedirect(route('profile.edit'));
        $this->assertNull($user->refresh()->avatar);
    }

    public function test_invalid_pictures_are_rejected()
    {
        $this->actingAs(User::factory()->create());
        $route = route('profile.avatar.update');
        $this->post($route, [])->assertSessionHasErrors('photo');
        $this->post($route, ['preset' => '../secret'])->assertSessionHasErrors('preset');
        $this->post($route, ['photo' => UploadedFile::fake()->image('big.jpg')->size(3000)])->assertSessionHasErrors('photo');
        $this->post($route, ['photo' => UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')])->assertSessionHasErrors('photo');
        $this->post($route, ['photo' => UploadedFile::fake()->createWithContent('x.jpg', '<?php echo 1;')])->assertSessionHasErrors('photo');
    }

    public function test_every_avatar_has_an_image_file()
    {
        foreach (array_keys(User::AVATAR_PRESETS) as $preset) {
            $this->assertFileExists(public_path("avatars/{$preset}.svg"));
        }
    }
}
