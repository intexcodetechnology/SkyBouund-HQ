<?php

namespace App\Http\Controllers;

use App\Models\WhatsAppTemplate;
use App\Services\AuditLog;
use App\Services\Tenancy\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WhatsAppTemplateController extends Controller
{
    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->can('tasks.view'), 403);
        $manage = $user->can('tasks.manage');
        $rules = [
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
            'body' => ['required', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
        ];
        if ($manage) {
            $rules['editor_limit'] = ['required', 'integer', 'min:0', 'max:20'];
            $rules['editor_ids'] = ['present', 'array', 'max:'.max(0, (int) $request->input('editor_limit'))];
            $rules['editor_ids.*'] = ['integer', 'distinct'];
        }
        $data = $request->validate($rules, ['editor_ids.max' => 'Select no more than the allowed number of editors.']);

        return DB::transaction(function () use ($data, $user, $manage) {
            $scope = app(TenantContext::class)->current();
            $template = WhatsAppTemplate::query()->lockForUpdate()->first();
            if ($template && $template->version !== (int) ($data['version'] ?? 0)) {
                throw ValidationException::withMessages(['version' => 'This template changed. Reload to see the latest version.']);
            }
            if (! $manage) {
                // Approved editors may change the wording, never the permissions.
                abort_unless($template && in_array($user->id, $template->editorIds(), true), 403);
            }
            $template ??= new WhatsAppTemplate(['version' => 0]);
            $template->body = $data['body'];
            if ($manage) {
                $template->editor_limit = (int) $data['editor_limit'];
            }
            $template->updated_by = $user->id;
            $template->version = $template->version + 1;
            $template->save();

            if ($manage) {
                $ids = array_map('intval', $data['editor_ids']);
                $active = DB::table('branch_memberships')->where($scope)->whereIn('user_id', $ids)->where('active', true)->sharedLock()->count();
                if ($active !== count($ids)) {
                    throw ValidationException::withMessages(['editor_ids' => 'Every editor must be an active member of this branch.']);
                }
                DB::table('whatsapp_template_editors')->where('template_id', $template->id)->delete();
                DB::table('whatsapp_template_editors')->insert(array_map(fn ($id) => [...$scope, 'template_id' => $template->id, 'user_id' => $id], $ids));
            }
            app(AuditLog::class)->record($user->id, $manage ? 'whatsapp_template.managed' : 'whatsapp_template.edited', 'whatsapp_template', $template->id, $manage ? ['editor_count' => count($data['editor_ids'])] : []);

            return back()->with('flash_title', 'Template saved')->with('success', $manage ? 'WhatsApp template and editor access saved.' : 'WhatsApp template saved.');
        });
    }
}
