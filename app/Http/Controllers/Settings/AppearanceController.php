<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class AppearanceController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('settings/appearance');
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate(['appearance' => 'required|in:light,dark', 'user_id' => 'required|integer']);
        abort_unless((int) $data['user_id'] === $request->user()->id, 409, 'The signed-in account has changed.');
        $request->user()->forceFill(['appearance' => $data['appearance']])->save();

        return response()->json(['appearance' => $data['appearance']]);
    }
}
