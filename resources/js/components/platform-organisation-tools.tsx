import { useForm } from "@inertiajs/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
type Structure = {
    branches: { id: string; name: string }[];
    groups: { id: string; name: string; branch_id: string }[];
    members: { id: number; name: string; branch_id: string }[];
};
export default function PlatformOrganisationTools({
    organizations,
}: {
    organizations: { id: string; name: string }[];
}) {
    const create = useForm({ name: "" });
    const group = useForm({ branch_id: "", name: "" });
    const assign = useForm({ branch_id: "", user_id: "", group_id: "", manager_user_id: "" });
    const [selected, setSelected] = useState("");
    const [data, setData] = useState<Structure>({ branches: [], groups: [], members: [] });
    const [error, setError] = useState("");
    async function load(id: string) {
        setError("");
        if (!id) {
            setData({ branches: [], groups: [], members: [] });
            return;
        }
        try {
            const response = await fetch(`/platform/organizations/${id}/structure`, {
                headers: { Accept: "application/json" },
            });
            if (!response.ok) throw Error("Unable to load organization assignments.");
            setData(await response.json());
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to load organization.");
        }
    }
    return (
        <div className="mb-6 grid gap-4">
            <section className="platform-section">
                <h2>Create organization</h2>
                <p>
                    New organizations require authorized membership and paid access before
                    activation.
                </p>
                <form
                    className="mt-3 flex flex-wrap gap-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        create.post("/platform/organizations", { onSuccess: () => create.reset() });
                    }}
                >
                    <input
                        className="hq-input max-w-md"
                        placeholder="Organization name"
                        aria-label="Organization name"
                        required
                        value={create.data.name}
                        onChange={(e) => create.setData("name", e.target.value)}
                    />
                    <Button disabled={create.processing}>Create Organization</Button>
                </form>
            </section>
            <section className="platform-section">
                <h2>Organization groups & assignments</h2>
                <label className="mt-3 block">
                    Organization
                    <select
                        className="hq-input max-w-md"
                        value={selected}
                        onChange={(e) => {
                            setSelected(e.target.value);
                            group.reset();
                            assign.reset();
                            void load(e.target.value);
                        }}
                    >
                        <option value="">Select organization</option>
                        {organizations.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.name}
                            </option>
                        ))}
                    </select>
                </label>
                {error && <p role="alert">{error}</p>}
                {selected && (
                    <div className="mt-5 grid gap-6 lg:grid-cols-2">
                        <form
                            className="grid gap-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                group.post(`/platform/organizations/${selected}/groups`, {
                                    onSuccess: () => {
                                        group.reset();
                                        void load(selected);
                                    },
                                });
                            }}
                        >
                            <h3>Create group</h3>
                            <label>
                                Branch
                                <select
                                    className="hq-input"
                                    required
                                    value={group.data.branch_id}
                                    onChange={(e) => group.setData("branch_id", e.target.value)}
                                >
                                    <option value="">Select branch</option>
                                    {data.branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Group name
                                <input
                                    className="hq-input"
                                    required
                                    value={group.data.name}
                                    onChange={(e) => group.setData("name", e.target.value)}
                                />
                            </label>
                            {Object.values(group.errors).map((e, i) => (
                                <p key={i} role="alert">
                                    {e}
                                </p>
                            ))}
                            <Button disabled={group.processing}>Create Group</Button>
                        </form>
                        <form
                            className="grid gap-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                assign.post(`/platform/organizations/${selected}/members`);
                            }}
                        >
                            <h3>Assign existing member</h3>
                            <p>Assignment does not grant additional account permissions.</p>
                            <label>
                                Branch
                                <select
                                    className="hq-input"
                                    required
                                    value={assign.data.branch_id}
                                    onChange={(e) => {
                                        assign.setData({
                                            branch_id: e.target.value,
                                            user_id: "",
                                            group_id: "",
                                            manager_user_id: "",
                                        });
                                    }}
                                >
                                    <option value="">Select branch</option>
                                    {data.branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Member
                                <select
                                    className="hq-input"
                                    required
                                    value={assign.data.user_id}
                                    onChange={(e) => assign.setData("user_id", e.target.value)}
                                >
                                    <option value="">Select member</option>
                                    {data.members
                                        .filter((m) => m.branch_id === assign.data.branch_id)
                                        .map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name}
                                            </option>
                                        ))}
                                </select>
                            </label>
                            <label>
                                Group
                                <select
                                    className="hq-input"
                                    value={assign.data.group_id}
                                    onChange={(e) => assign.setData("group_id", e.target.value)}
                                >
                                    <option value="">No group</option>
                                    {data.groups
                                        .filter((g) => g.branch_id === assign.data.branch_id)
                                        .map((g) => (
                                            <option key={g.id} value={g.id}>
                                                {g.name}
                                            </option>
                                        ))}
                                </select>
                            </label>
                            <label>
                                Supervisor
                                <select
                                    className="hq-input"
                                    value={assign.data.manager_user_id}
                                    onChange={(e) =>
                                        assign.setData("manager_user_id", e.target.value)
                                    }
                                >
                                    <option value="">No supervisor</option>
                                    {data.members
                                        .filter((m) => m.branch_id === assign.data.branch_id)
                                        .map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name}
                                            </option>
                                        ))}
                                </select>
                            </label>
                            {Object.values(assign.errors).map((e, i) => (
                                <p key={i} role="alert">
                                    {e}
                                </p>
                            ))}
                            <Button disabled={assign.processing}>Save Assignment</Button>
                        </form>
                    </div>
                )}
            </section>
        </div>
    );
}
