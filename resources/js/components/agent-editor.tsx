import { useForm, router } from "@inertiajs/react";
import { Button } from "@/components/ui/button";
import AgentReminder from "@/components/agent-reminder";
export default function AgentEditor({
    agent,
    groups,
}: {
    agent: { id: number; name: string; group_id: string | null; manager_user_id: number | null };
    groups: { id: string; name: string }[];
}) {
    const form = useForm({
        name: agent.name,
        group_id: agent.group_id ?? "",
        manager_user_id: agent.manager_user_id ? String(agent.manager_user_id) : "",
    });
    return (
        <details className="mt-3">
            <summary className="cursor-pointer">Edit assignment</summary>
            <form
                className="mt-3 grid gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/agents/${agent.id}`);
                }}
            >
                <label>
                    Name
                    <input
                        className="hq-input"
                        required
                        value={form.data.name}
                        onChange={(e) => form.setData("name", e.target.value)}
                    />
                </label>
                <label>
                    Group
                    <select
                        className="hq-input"
                        value={form.data.group_id}
                        onChange={(e) => form.setData("group_id", e.target.value)}
                    >
                        <option value="">No group</option>
                        {groups.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Supervisor ID
                    <input
                        className="hq-input"
                        type="number"
                        value={form.data.manager_user_id}
                        onChange={(e) => form.setData("manager_user_id", e.target.value)}
                    />
                    {form.errors.manager_user_id && (
                        <span role="alert">{form.errors.manager_user_id}</span>
                    )}
                </label>
                <Button disabled={form.processing}>Save Agent</Button>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.post(`/agents/${agent.id}/password-reset`)}
                >
                    Queue Password Reset
                </Button>
                <a href={`/customers?list=all&agent=${agent.id}`}>View assigned customers</a>
            </form>
            <AgentReminder agent={agent.id} />
        </details>
    );
}
