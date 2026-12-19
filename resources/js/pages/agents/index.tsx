import AgentEditor from "@/components/agent-editor";
import { Head, router, useForm } from "@inertiajs/react";
import { useState } from "react";
import { Panel, PageIntro, Empty } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { money } from "@/components/billing-ui";
type Agent = {
    id: number;
    agent_code: string;
    name: string;
    email: string;
    account_status: string;
    group_id: string | null;
    manager_user_id: number | null;
};
export default function Agents({
    agents,
    usage,
    groups,
    extraAgentMonthlyAmount,
}: {
    agents: Agent[];
    usage: {
        purchased: number;
        occupied: number;
        available: number;
        own_extra: number;
        own_available: number;
    } | null;
    groups: { id: string; name: string }[];
    extraAgentMonthlyAmount: number | null;
}) {
    const form = useForm({
        name: "",
        email: "",
        password: "",
        password_confirmation: "",
        group_id: "",
        manager_user_id: "",
    });
    const group = useForm({ name: "" });
    const purchase = useForm({ quantity: 1, confirm: true });
    const [quote, setQuote] = useState<{
        subtotal: number;
        monthly_amount: number;
        renewal_date: string;
    } | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    async function prepare() {
        setError("");
        setLoading(true);
        try {
            const token = decodeURIComponent(
                document.cookie
                    .split("; ")
                    .find((c) => c.startsWith("XSRF-TOKEN="))
                    ?.slice(11) ?? "",
            );
            const response = await fetch("/agents/extra-capacity", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-XSRF-TOKEN": token,
                },
                body: JSON.stringify({ quantity: purchase.data.quantity }),
            });
            const data = await response.json();
            if (!response.ok) throw Error(data.message ?? "Unable to prepare purchase.");
            setQuote(data);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to prepare purchase.");
        } finally {
            setLoading(false);
        }
    }
    return (
        <>
            <Head title="Agent Management" />
            <div className="workspace-agent-tools space-y-6">
                <Panel>
                    <PageIntro description="Manage agents in your authorized branch. Your Admin account counts toward purchased user slots." />
                    {usage && (
                        <p className="mt-4">
                            Purchased slots: <strong>{usage.purchased}</strong> · Occupied:{" "}
                            <strong>{usage.occupied}</strong> · Available:{" "}
                            <strong>{usage.available}</strong>
                            {usage.own_extra > 0 && (
                                <>
                                    {" "}
                                    ({usage.own_available} of your {usage.own_extra} extra seats)
                                </>
                            )}
                        </p>
                    )}
                    {usage && (
                        <p className="mt-1 text-sm text-muted-foreground">
                            Available counts shared seats and your own extra seats, not those held by
                            other Admins.
                        </p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                        <label>
                            Additional agents{" "}
                            <input
                                aria-label="Additional agents"
                                type="number"
                                min={1}
                                max={1000}
                                value={purchase.data.quantity}
                                onChange={(e) =>
                                    purchase.setData("quantity", Number(e.target.value))
                                }
                                className="hq-input w-24"
                            />
                        </label>
                        <Button onClick={prepare} disabled={loading || !extraAgentMonthlyAmount}>
                            {loading ? "Calculating…" : "Add Extra Agent"}
                        </Button>
                        {extraAgentMonthlyAmount && (
                            <span>
                                {money(extraAgentMonthlyAmount)} per agent/month, prorated to
                                renewal.
                            </span>
                        )}
                    </div>
                    {error && <p role="alert">{error}</p>}
                </Panel>
                <Panel>
                    <h2>Create agent</h2>
                    <form
                        className="mt-4 grid gap-4 sm:grid-cols-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post("/agents", { onSuccess: () => form.reset() });
                        }}
                    >
                        {(["name", "email", "password", "password_confirmation"] as const).map(
                            (key) => (
                                <label key={key}>
                                    {
                                        {
                                            name: "Full name",
                                            email: "Email",
                                            password: "Temporary password",
                                            password_confirmation: "Confirm temporary password",
                                        }[key]
                                    }
                                    <input
                                        className="hq-input"
                                        type={
                                            key.includes("password")
                                                ? "password"
                                                : key === "email"
                                                  ? "email"
                                                  : "text"
                                        }
                                        required
                                        autoComplete={
                                            key.includes("password")
                                                ? "new-password"
                                                : key === "email"
                                                  ? "email"
                                                  : "name"
                                        }
                                        value={form.data[key]}
                                        onChange={(e) => form.setData(key, e.target.value)}
                                    />
                                    {form.errors[key] && (
                                        <span role="alert">{form.errors[key]}</span>
                                    )}
                                </label>
                            ),
                        )}
                        <label>
                            Group
                            <select
                                className="hq-input"
                                value={form.data.group_id}
                                onChange={(e) => form.setData("group_id", e.target.value)}
                            >
                                <option value="">No group</option>
                                {groups.map((g) => (
                                    <option value={g.id} key={g.id}>
                                        {g.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <Button disabled={form.processing || !usage?.available}>
                            Create Agent
                        </Button>
                    </form>
                </Panel>
                <Panel>
                    <h2>Groups</h2>
                    <form
                        className="mt-4 flex gap-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            group.post("/agents/groups", { onSuccess: () => group.reset() });
                        }}
                    >
                        <input
                            className="hq-input"
                            aria-label="Group name"
                            required
                            value={group.data.name}
                            onChange={(e) => group.setData("name", e.target.value)}
                            placeholder="Group name"
                        />
                        <Button disabled={group.processing}>Create Group</Button>
                    </form>
                </Panel>
                <Panel>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr>
                                    {[
                                        "Agent ID",
                                        "Name / email",
                                        "Manager ID",
                                        "Status",
                                        "Actions",
                                    ].map((h) => (
                                        <th className="p-3 text-left" key={h}>
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {agents.map((a) => (
                                    <tr key={a.id}>
                                        <td className="p-3">{a.agent_code}</td>
                                        <td className="p-3">
                                            {a.name}
                                            <AgentEditor agent={a} groups={groups} />
                                            <br />
                                            {a.email}
                                        </td>
                                        <td className="p-3">{a.manager_user_id ?? "—"}</td>
                                        <td className="p-3">{a.account_status}</td>
                                        <td className="p-3">
                                            <Button
                                                variant="outline"
                                                onClick={() =>
                                                    router.post(`/agents/${a.id}/status`, {
                                                        status:
                                                            a.account_status === "active"
                                                                ? "suspended"
                                                                : "active",
                                                    })
                                                }
                                            >
                                                {a.account_status === "active"
                                                    ? "Suspend"
                                                    : "Activate"}
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {!agents.length && <Empty>No agents created yet.</Empty>}
                </Panel>
            </div>
            <Dialog
                open={!!quote}
                onOpenChange={(open) => {
                    if (!open) setQuote(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirm extra agent capacity</DialogTitle>
                        <DialogDescription>
                            TEST PAYMENT — No real money will be charged.
                        </DialogDescription>
                    </DialogHeader>
                    {quote && (
                        <>
                            <p>
                                Due now: {money(quote.subtotal)} before configured tax. Monthly
                                renewal addition: {money(quote.monthly_amount)}.
                            </p>
                            <p>Prorated to {new Date(quote.renewal_date).toLocaleDateString()}.</p>
                            <p>
                                Slots become available only after verified successful test payment.
                            </p>
                            <Button
                                disabled={purchase.processing}
                                onClick={() => purchase.post("/agents/extra-capacity")}
                            >
                                Continue to Payment
                            </Button>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
