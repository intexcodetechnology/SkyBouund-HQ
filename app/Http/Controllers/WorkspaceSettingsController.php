<?php

namespace App\Http\Controllers;

use App\Models\ProductModel;
use App\Models\WhatsAppTemplate;
use App\Services\Billing\BillingAccess;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspacePreferences;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class WorkspaceSettingsController extends Controller
{
    private function scope(Request $request): array
    {
        abort_unless($request->user()->can('settings.view'), 403);
        $scope = app(TenantContext::class)->current();
        abort_unless(DB::connection('billing')->table('organisation_members')->where('organisation_id', $scope['organisation_id'])->where('user_id', $request->user()->id)->where('is_admin', true)->where('active', true)->exists(), 403);

        return $scope;
    }

    public function index(Request $request, ?string $section = null)
    {
        $scope = $this->scope($request);
        abort_if($section && ! in_array($section, WorkspacePreferences::SECTIONS, true), 404);
        if ($section === 'products') {
            abort_unless($request->user()->can('products.view') && ($request->attributes->get('subscription_features')['products'] ?? false), 403);
        }
        $preferences = app(WorkspacePreferences::class);
        $settings = $preferences->all($scope['organisation_id']);
        $workspace = [];
        foreach ($preferences->defaults() as $key => $defaults) {
            $workspace[$key] = array_replace($defaults, $settings['workspace'][$key] ?? []);
        }
        $workspace['organization']['name'] = DB::table('organisations')->where('id', $scope['organisation_id'])->value('name');
        $branches = DB::table('branches')->where('organisation_id', $scope['organisation_id'])->orderBy('name')->get()->map(fn ($branch) => ['id' => $branch->id, 'name' => $branch->name, ...($settings['workspace']['branches'][$branch->id] ?? ['address' => '', 'contact' => '', 'active' => true])]);

        return Inertia::render('system-settings/index', [
            'section' => $section, 'preferences' => $workspace, 'revision' => $settings['workspace_revision'] ?? 0,
            'branches' => $branches, 'activeBranch' => $scope['branch_id'],
            'switchableBranches' => collect($request->attributes->get('workspace')['branches'] ?? [])->pluck('branch_id')->values(),
            'branchLimit' => app(BillingAccess::class)->current($scope['organisation_id'])?->snapshot['limits']['branches'] ?? 0,
            'products' => $section === 'products' ? ProductModel::with('category')->orderBy('name')->get() : [],
            'templates' => array_values($settings['workspace']['whatsapp'][$scope['branch_id']] ?? []),
            'timezones' => $section === 'regional' ? timezone_identifiers_list() : [],
            'outcomes' => config('crm.outcomes'),
        ]);
    }

    public function save(Request $request, string $section)
    {
        $scope = $this->scope($request);
        $rules = match ($section) {
            'organization' => ['name' => 'required|string|max:200', 'registration_number' => 'nullable|string|max:120', 'address' => 'nullable|string|max:1500', 'phone' => ['nullable', 'regex:/^\+[1-9][0-9]{6,14}$/'], 'email' => 'nullable|email|max:255', 'logo_file' => 'nullable|file|mimes:png,jpg,jpeg,webp|max:2048', 'remove_logo' => 'sometimes|boolean'],
            'branches' => ['id' => 'nullable|uuid', 'name' => 'required|string|max:200', 'address' => 'nullable|string|max:1500', 'contact' => 'nullable|string|max:255', 'active' => 'required|boolean'],
            'calling' => ['mode' => 'required|in:manual', 'retry_minutes' => 'required|integer|min:1|max:10080', 'max_attempts' => 'required|integer|min:1|max:20', 'start' => 'required|date_format:H:i', 'end' => 'required|date_format:H:i|after:start', 'outcomes' => 'required|array|min:1', 'outcomes.*' => ['required', Rule::in(array_keys(config('crm.outcomes')))], 'respect_dnc' => 'required|accepted'],
            'notifications' => array_fill_keys(['tasks', 'follow_up', 'callback', 'overdue', 'expiry', 'email', 'in_app'], 'required|boolean'),
            'regional' => ['timezone' => 'required|timezone', 'date_format' => 'required|in:DD/MM/YYYY,MM/DD/YYYY,YYYY-MM-DD', 'time_format' => 'required|in:12,24', 'days' => 'required|array|min:1|max:7', 'days.*' => 'required|distinct|in:Mon,Tue,Wed,Thu,Fri,Sat,Sun', 'start' => 'required|date_format:H:i', 'end' => 'required|date_format:H:i|after:start', 'currency' => 'required|in:MYR'],
            'whatsapp' => ['id' => 'nullable|uuid', 'title' => 'required|string|max:100', 'category' => 'required|in:introduction,promotion,follow_up,appointment,expiry,callback', 'body' => 'required|string|max:1000'],
            default => abort(404),
        };
        $validated = $request->validate(['revision' => 'required|integer|min:0', 'organisation_id' => 'prohibited', 'branch_id' => 'prohibited', ...$rules]);
        $revision = $validated['revision'];
        unset($validated['revision']);
        if ($section === 'notifications' && ($validated['email'] || $validated['in_app'])) {
            throw ValidationException::withMessages(['email' => 'Reminder delivery channels are KIV until the notification workers are connected.']);
        }
        if ($section === 'whatsapp' && preg_match_all('/\{\{\s*([^{}]+)\s*\}\}/', $validated['body'], $matches)) {
            foreach ($matches[1] as $variable) {
                if (! in_array(trim($variable), WhatsAppTemplate::VARIABLES, true)) {
                    throw ValidationException::withMessages(['body' => 'Use only these variables: {{'.implode('}}, {{', WhatsAppTemplate::VARIABLES).'}}.']);
                }
            }
        }
        $uploaded = null;
        if ($request->hasFile('logo_file')) {
            $uploaded = $request->file('logo_file')->store('workspace-logos/'.$scope['organisation_id'], 'local');
        }
        try {
            DB::connection('billing')->transaction(function () use ($request, $scope, $section, $validated, $revision, $uploaded) {
                $db = DB::connection('billing');
                $org = $scope['organisation_id'];
                // Configuration writes and their authority checks use one connection.
                // Locking this membership on the separate CRM connection would block branch creation.
                abort_unless($db->table('branch_memberships')->where($scope)->where('user_id', $request->user()->id)->where('active', true)->sharedLock()->exists(), 403);
                abort_unless($db->table('organisation_members')->where('organisation_id', $org)->where('user_id', $request->user()->id)->where('is_admin', true)->where('active', true)->sharedLock()->exists(), 403);
                $db->table('workspace_settings')->insertOrIgnore(['organisation_id' => $org, 'settings' => '{}', 'created_at' => now(), 'updated_at' => now()]);
                $row = $db->table('workspace_settings')->where('organisation_id', $org)->lockForUpdate()->first();
                $settings = json_decode($row->settings, true);
                if (($settings['workspace_revision'] ?? 0) !== (int) $revision) {
                    throw ValidationException::withMessages(['revision' => 'Settings changed in another tab. Reload before saving.']);
                }
                $data = $validated;
                if ($section === 'organization') {
                    unset($data['logo_file'], $data['remove_logo']);
                    $data['logo'] = $uploaded ?? ($settings['workspace']['organization']['logo'] ?? null);
                    if ($request->boolean('remove_logo') && ! $uploaded) {
                        $data['logo'] = null;
                    }
                    $db->table('organisations')->where('id', $org)->update(['name' => $data['name'], 'updated_at' => now()]);
                }
                if ($section === 'branches') {
                    $id = $data['id'] ?? null;
                    if ($id) {
                        abort_unless($db->table('branches')->where('organisation_id', $org)->where('id', $id)->exists(), 404);
                    }
                    if ($id === $scope['branch_id'] && ! $data['active']) {
                        throw ValidationException::withMessages(['active' => 'Switch to another authorized active branch before deactivating this branch.']);
                    }
                    if ($db->table('branches')->where('organisation_id', $org)->get()->contains(fn ($branch) => $branch->id !== $id && (Str::lower($settings['workspace']['branches'][$branch->id]['name'] ?? $branch->name) === Str::lower($data['name']) || (! $id && Str::lower($branch->name) === Str::lower($data['name']))))) {
                        throw ValidationException::withMessages(['name' => 'A branch with this name already exists.']);
                    }
                    if (! $id) {
                        $limit = app(BillingAccess::class)->current($org)?->snapshot['limits']['branches'] ?? 0;
                        if ($db->table('branches')->where('organisation_id', $org)->count() >= $limit) {
                            throw ValidationException::withMessages(['name' => 'Your subscription branch limit has been reached.']);
                        }
                        $id = (string) Str::uuid();
                        $db->table('branches')->insert(['id' => $id, 'organisation_id' => $org, 'name' => $data['name'], 'created_at' => now(), 'updated_at' => now()]);
                        $db->table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $id, 'user_id' => $request->user()->id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                    }
                    unset($data['id']);
                    $settings['workspace']['branches'][$id] = $data;
                } elseif ($section === 'whatsapp') {
                    $templates = $settings['workspace']['whatsapp'][$scope['branch_id']] ?? [];
                    $id = $data['id'] ?? null;
                    if ($id) {
                        abort_unless(isset($templates[$id]), 404);
                    }
                    if (! $id && count($templates) >= 50) {
                        throw ValidationException::withMessages(['title' => 'A branch can have up to 50 templates.']);
                    }
                    $id ??= (string) Str::uuid();
                    $data['id'] = $id;
                    $settings['workspace']['whatsapp'][$scope['branch_id']][$id] = $data;
                } else {
                    $settings['workspace'][$section] = $data;
                }
                $settings['workspace_revision'] = (int) $revision + 1;
                $db->table('workspace_settings')->where('organisation_id', $org)->update(['settings' => json_encode($settings, JSON_THROW_ON_ERROR), 'updated_at' => now()]);
                app(BillingAccess::class)->audit($request->user()->id, 'workspace.'.$section.'_updated', $scope['branch_id'], $org, ['fields' => array_keys($data)]);
            }, 3);
        } catch (\Throwable $error) {
            if ($uploaded) {
                Storage::disk('local')->delete($uploaded);
            }
            throw $error;
        }

        return back()->with('success', 'Workspace settings saved.');
    }

    public function logo(Request $request)
    {
        $scope = $this->scope($request);
        $logo = app(WorkspacePreferences::class)->section($scope['organisation_id'], 'organization')['logo'];
        abort_unless($logo && str_starts_with($logo, 'workspace-logos/'.$scope['organisation_id'].'/'), 404);

        return Storage::disk('local')->response($logo, headers: ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }
}
