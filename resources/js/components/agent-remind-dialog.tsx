import { X, Send, CalendarPlus } from "lucide-react";
import { useForm } from "@inertiajs/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/workspace";

export const REMINDER_TOPICS: Record<string, string> = {
    customers: "Customer database",
    calling: "Auto calling list",
    follow_ups: "Follow-up tasks",
    template: "WhatsApp template",
    catalogue: "Product catalogue",
    other: "Other",
};

/** Ready-made wording for each topic, so a reminder takes one click. */
const SUGGESTIONS: Record<string, string> = {
    customers:
        "Please update your customer records — some details and outcomes are missing.",
    calling:
        "Please work through your auto calling list. Some customers have been waiting for a call.",
    follow_ups: "You have overdue follow-up tasks. Please complete them today.",
    template:
        "Please review the WhatsApp follow-up template and update it where needed.",
    catalogue:
        "Please check the product catalogue and update any outdated products or prices.",
    other: "",
};

export type RemindTarget = {
    agent: { id: number; name: string };
    /** Opens on the customer follow-up form with this customer chosen. */
    customer?: string;
    /** Opens on the work reminder form with this topic chosen. */
    topic?: string;
};

type CustomerOption = {
    id: string;
    display_name: string;
    can_remind: boolean;
    outcome?: string | null;
};

function tomorrow() {
    return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
}

export default function AgentRemindDialog({
    target,
    customers,
    onClose,
}: {
    target: RemindTarget;
    /** The agent's customers, when the page already has them; otherwise they are loaded. */
    customers?: CustomerOption[];
    onClose: () => void;
}) {
    const [mode, setMode] = useState<"work" | "customer">(
        target.customer !== undefined ? "customer" : "work",
    );
    const [options, setOptions] = useState<CustomerOption[] | null>(
        customers ?? null,
    );
    const work = useForm({
        topic: target.topic ?? "calling",
        message: SUGGESTIONS[target.topic ?? "calling"],
        due_on: tomorrow(),
    });
    const followUp = useForm({
        customer_id: target.customer ?? "",
        title: "Follow up with customer",
        due_on: tomorrow(),
    });
    const id = target.agent.id;

    useEffect(() => {
        if (customers || mode !== "customer" || options) return;
        let live = true;
        fetch(`/agents/${id}/customers`, {
            headers: { Accept: "application/json" },
            credentials: "same-origin",
        })
            .then((r) => (r.ok ? r.json() : []))
            .then((rows: CustomerOption[]) => live && setOptions(rows))
            .catch(() => live && setOptions([]));
        return () => {
            live = false;
        };
    }, [customers, mode, options, id]);

    const remindable = (options ?? []).filter((c) => c.can_remind);
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Remind {target.agent.name}</DialogTitle>
                    <DialogDescription>
                        The agent sees the reminder on their dashboard until
                        they mark it done.
                    </DialogDescription>
                </DialogHeader>
                <div
                    className="hq-chip-list"
                    role="group"
                    aria-label="Reminder type"
                >
                    <button
                        type="button"
                        className="hq-chip"
                        aria-pressed={mode === "work"}
                        onClick={() => setMode("work")}
                    >
                        Missed work
                    </button>
                    <button
                        type="button"
                        className="hq-chip"
                        aria-pressed={mode === "customer"}
                        onClick={() => setMode("customer")}
                    >
                        Customer follow-up
                    </button>
                </div>
                {mode === "work" ? (
                    <form
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            work.post(`/agents/${id}/nudge`, {
                                preserveScroll: true,
                                onSuccess: onClose,
                            });
                        }}
                    >
                        <Field
                            name="topic"
                            label="What was missed"
                            error={work.errors.topic}
                            required
                        >
                            <select
                                id="topic"
                                className="hq-input"
                                value={work.data.topic}
                                onChange={(e) =>
                                    work.setData({
                                        ...work.data,
                                        topic: e.target.value,
                                        message:
                                            SUGGESTIONS[e.target.value] ||
                                            work.data.message,
                                    })
                                }
                            >
                                {Object.entries(REMINDER_TOPICS).map(
                                    ([key, label]) => (
                                        <option key={key} value={key}>
                                            {label}
                                        </option>
                                    ),
                                )}
                            </select>
                        </Field>
                        <Field
                            name="message"
                            label="Message"
                            error={work.errors.message}
                            required
                        >
                            <textarea
                                id="message"
                                className="hq-input min-h-24"
                                required
                                maxLength={500}
                                value={work.data.message}
                                onChange={(e) =>
                                    work.setData("message", e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            name="due_on"
                            label="Complete by"
                            error={work.errors.due_on}
                        >
                            <input
                                id="due_on"
                                className="hq-input"
                                type="date"
                                min={new Date().toISOString().slice(0, 10)}
                                value={work.data.due_on}
                                onChange={(e) =>
                                    work.setData("due_on", e.target.value)
                                }
                            />
                        </Field>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                <X aria-hidden="true" />
                                Cancel
                            </Button>
                            <Button disabled={work.processing}>
                                <Send aria-hidden="true" />
                                Send Reminder
                            </Button>
                        </DialogFooter>
                    </form>
                ) : (
                    <form
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            followUp.post(`/agents/${id}/reminder`, {
                                preserveScroll: true,
                                onSuccess: onClose,
                            });
                        }}
                    >
                        <Field
                            name="customer_id"
                            label="Customer"
                            error={followUp.errors.customer_id}
                            required
                        >
                            <select
                                id="customer_id"
                                className="hq-input"
                                required
                                value={followUp.data.customer_id}
                                onChange={(e) =>
                                    followUp.setData(
                                        "customer_id",
                                        e.target.value,
                                    )
                                }
                            >
                                <option value="">
                                    {!options
                                        ? "Loading…"
                                        : remindable.length
                                          ? "Choose a customer"
                                          : "No customers to follow up"}
                                </option>
                                {remindable.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.display_name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field
                            name="title"
                            label="Follow-up task"
                            error={followUp.errors.title}
                            required
                        >
                            <input
                                id="title"
                                className="hq-input"
                                required
                                maxLength={200}
                                value={followUp.data.title}
                                onChange={(e) =>
                                    followUp.setData("title", e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            name="due_on"
                            label="Due date"
                            error={followUp.errors.due_on}
                            required
                        >
                            <input
                                id="due_on"
                                className="hq-input"
                                type="date"
                                required
                                value={followUp.data.due_on}
                                onChange={(e) =>
                                    followUp.setData("due_on", e.target.value)
                                }
                            />
                        </Field>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                <X aria-hidden="true" />
                                Cancel
                            </Button>
                            <Button disabled={followUp.processing}>
                                <CalendarPlus aria-hidden="true" />
                                Assign Follow-up
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
