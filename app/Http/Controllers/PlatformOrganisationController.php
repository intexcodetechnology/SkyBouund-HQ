<?php

namespace App\Http\Controllers;

use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class PlatformOrganisationController extends Controller
{
    public function structure(Request $r, string $organisation)
    {
        $db = DB::connection('billing');
        abort_unless($db->table('organisations')->where('id', $organisation)->exists(), 404);

        return response()->json(['branches' => $db->table('branches')->where('organisation_id', $organisation)->orderBy('name')->get(['id', 'name']), 'groups' => $db->table('workspace_groups')->where('organisation_id', $organisation)->get(['id', 'name', 'branch_id']), 'members' => $db->table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.organisation_id', $organisation)->where('m.active', true)->limit(1000)->get(['u.id', 'u.name', 'm.branch_id'])]);
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:255',
            'has_branch' => 'required|boolean',
            'branch_name' => 'exclude_unless:has_branch,true|required|string|max:200',
            'group_name' => 'required|string|max:120',
        ], attributes: ['name' => 'organization name', 'has_branch' => 'branch']);
        DB::connection('billing')->transaction(function () use ($r, $data) {
            $id = (string) Str::uuid();
            $branch = (string) Str::uuid();
            $db = DB::connection('billing');
            $db->table('organisations')->insert(['id' => $id, 'name' => $data['name'], 'workspace_status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
            // Only one branch is created, because plans can be limited to a single branch.
            $db->table('branches')->insert(['id' => $branch, 'organisation_id' => $id, 'name' => $data['branch_name'] ?? 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
            $db->table('workspace_groups')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $id, 'branch_id' => $branch, 'name' => $data['group_name'], 'created_at' => now(), 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'platform.organisation_created', $id, $id);
        });

        return back()->with('success', 'Organization, branch and group created. Paid subscription and authorized membership are still required for access.');
    }

    public function group(Request $r, string $organisation)
    {
        $data = $r->validate(['name' => 'required|string|max:120', 'branch_id' => 'required|uuid']);
        $db = DB::connection('billing');
        abort_unless($db->table('branches')->where('organisation_id', $organisation)->where('id', $data['branch_id'])->exists(), 404);
        $id = (string) Str::uuid();
        $db->table('workspace_groups')->insert(['id' => $id, 'organisation_id' => $organisation, 'branch_id' => $data['branch_id'], 'name' => $data['name'], 'created_at' => now(), 'updated_at' => now()]);
        app(BillingAccess::class)->audit($r->user()->id, 'platform.group_created', $id, $organisation);

        return back()->with('success', 'Group created.');
    }

    public function member(Request $r, string $organisation)
    {
        $data = $r->validate(['user_id' => 'required|integer', 'branch_id' => 'required|uuid', 'group_id' => 'nullable|uuid', 'manager_user_id' => 'nullable|integer']);
        $db = DB::connection('billing');
        $scope = ['organisation_id' => $organisation, 'branch_id' => $data['branch_id']];
        abort_unless($db->table('branch_memberships')->where($scope)->where('user_id', $data['user_id'])->exists(), 404);
        if ($data['group_id'] ?? null) {
            abort_unless($db->table('workspace_groups')->where($scope)->where('id', $data['group_id'])->exists(), 422);
        }if ($data['manager_user_id'] ?? null) {
            abort_unless($db->table('branch_memberships')->where($scope)->where('user_id', $data['manager_user_id'])->where('active', true)->exists(), 422);
        }
        $db->transaction(function () use ($db, $scope, $data, $organisation) {
            $db->table('organisations')->where('id', $organisation)->lockForUpdate()->firstOrFail();
            $capacity = app(AgentCapacity::class);
            $current = app(BillingAccess::class)->current($organisation);
            $before = $capacity->overflow($capacity->seats($organisation, $current));
            $db->table('branch_memberships')->where($scope)->where('user_id', $data['user_id'])->update(['group_id' => $data['group_id'] ?? null, 'manager_user_id' => $data['manager_user_id'] ?? null, 'updated_at' => now()]);
            if ($capacity->overflow($capacity->seats($organisation, $current)) > $before) {
                throw ValidationException::withMessages(['manager_user_id' => 'No seat is available under this supervisor. The member is using an extra seat that belongs to their current Admin.']);
            }
        });
        app(BillingAccess::class)->audit($r->user()->id, 'platform.group_member_assigned', (string) $data['user_id'], $organisation);

        return back()->with('success', 'Group assignment updated. No account privileges were changed.');
    }
}
