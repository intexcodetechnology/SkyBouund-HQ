import { useState } from "react";
import { useForm } from "@inertiajs/react";
import { Button } from "@/components/ui/button";
export default function AgentReminder({ agent }: { agent: number }) {
    const [customers, setCustomers] = useState<{ id: string; display_name: string }[]>([]);
    const [error, setError] = useState("");
    const form = useForm({ customer_id: "", title: "Customer follow-up", due_on: "" });
    return (
        <details
            className="mt-3"
            onToggle={async (e) => {
                if (!e.currentTarget.open) return;
                try {
                    const response = await fetch(`/agents/${agent}/customers`, {
                        headers: { Accept: "application/json" },
                    });
                    if (!response.ok) throw Error("Unable to load assigned customers.");
                    setCustomers(await response.json());
                } catch (e) {
                    setError(e instanceof Error ? e.message : "Unable to load customers.");
                }
            }}
        >
            <summary className="cursor-pointer">Assign follow-up reminder</summary>
            <form
                className="mt-3 grid gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/agents/${agent}/reminder`, { onSuccess: () => form.reset() });
                }}
            >
                <label>
                    Assigned customer
                    <select
                        className="hq-input"
                        required
                        value={form.data.customer_id}
                        onChange={(e) => form.setData("customer_id", e.target.value)}
                    >
                        <option value="">Choose a customer</option>
                        {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.display_name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Reminder
                    <input
                        className="hq-input"
                        required
                        value={form.data.title}
                        onChange={(e) => form.setData("title", e.target.value)}
                    />
                </label>
                <label>
                    Due date
                    <input
                        className="hq-input"
                        required
                        type="date"
                        value={form.data.due_on}
                        onChange={(e) => form.setData("due_on", e.target.value)}
                    />
                </label>
                {(error || Object.values(form.errors)[0]) && (
                    <p role="alert">{error || Object.values(form.errors)[0]}</p>
                )}
                <Button disabled={form.processing}>Assign Reminder</Button>
            </form>
        </details>
    );
}
