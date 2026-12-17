<?php

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(DatabaseMigrations::class);

it('stores replaces and removes private profile photos for both account roles', function ($role) {
    Storage::fake('local');
    $user = User::factory()->create(['platform_role' => $role]);
    $this->actingAs($user)->post('/settings/profile/photo', ['photo' => UploadedFile::fake()->image('portrait.jpg', 800, 600)])
        ->assertSessionHasNoErrors()->assertRedirect();
    $first = $user->fresh();
    $path = $first->profile_photo_path;
    expect($path)->toStartWith('profile-photos/'.$user->id.'/');
    Storage::disk('local')->assertExists($path);
    expect(getimagesizefromstring(Storage::disk('local')->get($path)))->toMatchArray([0 => 512, 1 => 512]);
    expect($first->toArray())->not->toHaveKey('profile_photo_path');
    $url = $first->avatar;
    $this->actingAs($first)->get($url)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    $other = User::factory()->create();
    $this->actingAs($other)->get($url)->assertForbidden();
    $this->actingAs($user)->post('/settings/profile/photo', ['photo' => UploadedFile::fake()->image('replacement.png')])->assertSessionHasNoErrors();
    Storage::disk('local')->assertMissing($path);
    expect($user->fresh()->avatar)->not->toBe($url);
    $replacement = $user->fresh()->profile_photo_path;
    $this->actingAs($user->fresh())->delete('/settings/profile/photo')->assertSessionHasNoErrors();
    expect($user->fresh()->avatar)->toBeNull();
    Storage::disk('local')->assertMissing($replacement);
})->with([null, 'super_admin']);

it('rejects invalid oversized and forged-owner uploads', function () {
    Storage::fake('local');
    $user = User::factory()->create();
    $this->actingAs($user);
    $this->post('/settings/profile/photo', ['photo' => UploadedFile::fake()->create('bad.svg', 1, 'image/svg+xml')])->assertSessionHasErrors('photo');
    $this->post('/settings/profile/photo', ['photo' => UploadedFile::fake()->image('large.jpg')->size(5121)])->assertSessionHasErrors('photo');
    $this->post('/settings/profile/photo', ['photo' => UploadedFile::fake()->image('photo.jpg'), 'user_id' => 999])->assertSessionHasErrors('user_id');
    expect($user->fresh()->profile_photo_path)->toBeNull();
    expect(Storage::disk('local')->allFiles())->toBeEmpty();
});
