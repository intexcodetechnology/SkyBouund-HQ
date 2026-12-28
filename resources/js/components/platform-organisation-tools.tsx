import { useForm } from "@inertiajs/react";
import { Building2, GitBranch, Plus, UserCheck, Users } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Panel } from "@/components/workspace";
import "../../css/customer-dialogs.css";
import "../../css/platform-users.css";

type Structure = {
    branches: { id: string; name: string }[];
    groups: { id: string; name: string; branch_id: string }[];
    members: { id: number; name: string; branch_id: string }[];
};
const emptyStructure: Structure = { branches: [], groups: [], members: [] };

/** Creates an organization with its first branch and group in one step. */
function CreateOrganization() {
    const form = useForm({ name: "", has_branch: "", branch_name: "", group_name: "" });
    const { data, errors } = form;
    const hasBranch = data.has_branch === "1";
    const branch = hasBranch ? data.branch_name.trim() : data.has_branch && "Headquarters";
    function submit(e: FormEvent) {
        e.preventDefault();
        form.post("/platform/organizations", {
            preserveScroll: true,
            onSuccess: () => form.reset(),
        });
    }
    return (
        <Panel title="Create organization">
            <form onSubmit={submit}>
                <div className="hq-org-steps">
                    <section className="hq-form-section">
                        <header>
                            <Building2 size={15} aria-hidden="true" />
                            <h3>1. Organization</h3>
                        </header>
                        <Field
                            name="org-name"
                            label="Organization name"
                            required
                            error={errors.name}
                        >
                            <Input
                                id="org-name"
                                required
                                maxLength={255}
                                placeholder="e.g. Rahman Travel Sdn Bhd"
                                value={data.name}
                                onChange={(e) => form.setData("name", e.target.value)}
                            />
                        </Field>
                    </section>
                    <section className="hq-form-section">
                        <header>
                            <GitBranch size={15} aria-hidden="true" />
                            <h3>2. Branch</h3>
                        </header>
                        <div className="grid gap-4">
                            <Field
                                name="org-has-branch"
                                label="Branch"
                                required
                                error={errors.has_branch}
                            >
                                <select
                                    id="org-has-branch"
                                    required
                                    value={data.has_branch}
                                    onChange={(e) =>
                                        form.setData((current) => ({
                                            ...current,
                                            has_branch: e.target.value,
                                            branch_name: "",
                                        }))
                                    }
                                >
                                    <option value="">Select an option</option>
                                    <option value="1">Have branch</option>
                                    <option value="0">Not have branch</option>
                                </select>
                            </Field>
                            {hasBranch && (
                                <Field
                                    name="org-branch-name"
                                    label="Branch name"
                                    required
                                    error={errors.branch_name}
                                >
                                    <Input
                                        id="org-branch-name"
                                        required
                                        maxLength={200}
                                        placeholder="e.g. Kuala Lumpur"
                                        value={data.branch_name}
                                        onChange={(e) =>
                                            form.setData("branch_name", e.target.value)
                                        }
                                    />
                                </Field>
                            )}
                        </div>
                    </section>
                    <section className="hq-form-section">
                        <header>
                            <Users size={15} aria-hidden="true" />
                            <h3>3. Group</h3>
                        </header>
                        <Field
                            name="org-group-name"
                            label="Group name"
                            required
                            error={errors.group_name}
                        >
                            <Input
                                id="org-group-name"
                                required
                                maxLength={120}
                                disabled={!branch}
                                placeholder="e.g. Sales Team A"
                                value={data.group_name}
                                onChange={(e) => form.setData("group_name", e.target.value)}
                            />
                        </Field>
                        <p className="hq-cell-sub hq-org-hint" aria-live="polite">
                            {branch
                                ? `This group will be created under ${branch}.`
                                : hasBranch
                                  ? "Enter the branch name first."
                                  : "Select a branch option first."}
                        </p>
                    </section>
                </div>
                <div className="hq-org-footer">
                    <p className="hq-cell-sub">
                        Members and a paid subscription are still required before the workspace
                        opens.
                    </p>
                    <Button className="hq-gold-button" disabled={form.processing || !branch}>
                        <Plus size={15} aria-hidden="true" />
                        Create Organization
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

function AssignMember({ organizations }: { organizations: { id: string; name: string }[] }) {
    const form = useForm({ branch_id: "", user_id: "", group_id: "", manager_user_id: "" });
    const { data, errors } = form;
    const [selected, setSelected] = useState("");
    const [structure, setStructure] = useState<Structure>(emptyStructure);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    // Ignores a slow response for an organization that is no longer selected.
    const latest = useRef("");
    async function choose(id: string) {
        latest.current = id;
        setSelected(id);
        setStructure(emptyStructure);
        setError("");
        form.reset();
        form.clearErrors();
        setLoading(Boolean(id));
        if (!id) return;
        try {
            const response = await fetch(`/platform/organizations/${id}/structure`, {
                headers: { Accept: "application/json" },
            });
            if (!response.ok) throw Error("Unable to load organization assignments.");
            const loaded = (await response.json()) as Structure;
            if (latest.current === id) setStructure(loaded);
        } catch (e) {
            if (latest.current === id)
                setError(e instanceof Error ? e.message : "Unable to load organization.");
        } finally {
            if (latest.current === id) setLoading(false);
        }
    }
    const members = structure.members.filter((m) => m.branch_id === data.branch_id);
    const groups = structure.groups.filter((g) => g.branch_id === data.branch_id);
    const noBranch = !data.branch_id;
    return (
        <Panel title="Organization groups & assignments">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/platform/organizations/${selected}/members`, {
                        preserveScroll: true,
                    });
                }}
            >
                <div className="hq-org-assign">
                    <section className="hq-form-section">
                        <header>
                            <Building2 size={15} aria-hidden="true" />
                            <h3>Select organization</h3>
                        </header>
                        <Field
                            name="assign-organization"
                            label="Organization"
                            required
                            error={error}
                        >
                            <select
                                id="assign-organization"
                                required
                                value={selected}
                                onChange={(e) => void choose(e.target.value)}
                            >
                                <option value="">Select organization</option>
                                {organizations.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <p className="hq-cell-sub hq-org-hint" aria-live="polite">
                            {loading
                                ? "Loading branches and members…"
                                : selected && !error
                                  ? `${structure.branches.length} branch(es), ${structure.groups.length} group(s)`
                                  : "Choose an organization to assign its members."}
                        </p>
                    </section>
                    <section className="hq-form-section">
                        <header>
                            <UserCheck size={15} aria-hidden="true" />
                            <h3>Assign existing member</h3>
                        </header>
                        <div className="hq-grid-form">
                            <Field
                                name="assign-branch"
                                label="Branch"
                                required
                                error={errors.branch_id}
                            >
                                <select
                                    id="assign-branch"
                                    required
                                    disabled={!structure.branches.length}
                                    value={data.branch_id}
                                    onChange={(e) =>
                                        form.setData({
                                            branch_id: e.target.value,
                                            user_id: "",
                                            group_id: "",
                                            manager_user_id: "",
                                        })
                                    }
                                >
                                    <option value="">Select branch</option>
                                    {structure.branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field
                                name="assign-member"
                                label="Member"
                                required
                                error={errors.user_id}
                            >
                                <select
                                    id="assign-member"
                                    required
                                    disabled={!members.length}
                                    value={data.user_id}
                                    onChange={(e) => form.setData("user_id", e.target.value)}
                                >
                                    <option value="">
                                        {noBranch || members.length
                                            ? "Select member"
                                            : "No members in this branch"}
                                    </option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field name="assign-group" label="Group" error={errors.group_id}>
                                <select
                                    id="assign-group"
                                    disabled={noBranch}
                                    value={data.group_id}
                                    onChange={(e) => form.setData("group_id", e.target.value)}
                                >
                                    <option value="">No group</option>
                                    {groups.map((g) => (
                                        <option key={g.id} value={g.id}>
                                            {g.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field
                                name="assign-supervisor"
                                label="Supervisor"
                                error={errors.manager_user_id}
                            >
                                <select
                                    id="assign-supervisor"
                                    disabled={noBranch}
                                    value={data.manager_user_id}
                                    onChange={(e) =>
                                        form.setData("manager_user_id", e.target.value)
                                    }
                                >
                                    <option value="">No supervisor</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                    </section>
                </div>
                <div className="hq-org-footer">
                    <p className="hq-cell-sub">
                        Assignment does not grant additional account permissions.
                    </p>
                    <Button
                        className="hq-gold-button"
                        disabled={form.processing || !data.user_id}
                    >
                        Save Assignment
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

export default function PlatformOrganisationTools({
    organizations,
}: {
    organizations: { id: string; name: string }[];
}) {
    return (
        <div className="mb-6 grid gap-6">
            <CreateOrganization />
            <AssignMember organizations={organizations} />
        </div>
    );
}
