<?php

namespace App\Http\Controllers;

use App\Models\WhatsAppTemplate;
use App\Services\AuditLog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WhatsAppTemplateController extends Controller
{
    /** Every member who can open Catalogue & Template may edit the branch wording; there is no editor allow-list. */
    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->can('tasks.view'), 403);
        $data = $request->validate([
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
            'body' => ['required', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
        ]);

        return DB::transaction(function () use ($data, $user) {
            $template = WhatsAppTemplate::query()->lockForUpdate()->first();
            if ($template && $template->version !== (int) ($data['version'] ?? 0)) {
                throw ValidationException::withMessages(['version' => 'This template changed. Reload to see the latest version.']);
            }
            $template ??= new WhatsAppTemplate(['version' => 0]);
            $template->body = $data['body'];
            $template->updated_by = $user->id;
            $template->version = $template->version + 1;
            $template->save();
            app(AuditLog::class)->record($user->id, 'whatsapp_template.edited', 'whatsapp_template', $template->id);

            return back()->with('flash_title', 'Template saved')->with('success', 'WhatsApp template saved.');
        });
    }
}
