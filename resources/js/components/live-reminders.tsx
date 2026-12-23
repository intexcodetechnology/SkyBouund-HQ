import { Link, router, usePage } from "@inertiajs/react";
import { BellRing } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Reminder = {
    id: string;
    topic: string;
    message: string;
    due_on: string | null;
    sender: string | null;
    created_at: string | null;
};

/** How often the agent's browser asks for new reminders while the tab is visible. */
const POLL_MS = 15_000;

/**
 * Pops up reminders an Admin sends to the signed-in agent, without a page reload:
 * a toast in the app, a system notification when the tab is in the background,
 * and a bell with the number still open. Seen reminders are remembered per user,
 * so each one pops up once, including any sent while the agent was away.
 */
export default function LiveReminders({ userId }: { userId: number }) {
    const page = usePage();
    const [open, setOpen] = useState<Reminder[]>([]);
    const storageKey = `hq-reminders-seen:${userId}`;
    const seen = useRef<Set<string> | null>(null);
    const path = useRef(page.url);
    path.current = page.url;

    const markDone = useCallback((id: string) => {
        router.post(`/dashboard/reminders/${id}/done`, {}, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setOpen((list) => list.filter((n) => n.id !== id)),
        });
    }, []);

    const check = useCallback(async () => {
        if (document.visibilityState === "hidden" && !("Notification" in window && Notification.permission === "granted")) return;
        let reminders: Reminder[];
        try {
            const response = await fetch("/dashboard/reminders/live", {
                headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
                credentials: "same-origin",
                cache: "no-store",
            });
            if (!response.ok) return;
            reminders = (await response.json()).reminders;
        } catch {
            return;
        }
        setOpen(reminders);

        if (!seen.current) {
            try {
                seen.current = new Set(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
            } catch {
                seen.current = new Set();
            }
        }
        const ids = new Set(reminders.map((n) => n.id));
        // Reminders closed elsewhere (e.g. on the dashboard) take their popup with them.
        seen.current.forEach((id) => {
            if (!ids.has(id)) toast.dismiss(`reminder-${id}`);
        });
        const fresh = reminders.filter((n) => !seen.current!.has(n.id));
        // Keep only ids still open, so the stored list does not grow forever.
        seen.current = ids;
        localStorage.setItem(storageKey, JSON.stringify([...ids]));
        if (!fresh.length) return;

        if (fresh.length > 3) {
            toast(`${fresh.length} new reminders from your Admin`, {
                id: "reminder-batch",
                icon: <BellRing size={16} className="hq-brand-text" />,
                description: "Open your dashboard to see them all.",
                duration: Infinity,
                closeButton: true,
                action: { label: "View", onClick: () => router.visit("/dashboard") },
            });
        }
        // Oldest first, so the newest toast ends up on top.
        for (const n of [...fresh].reverse()) {
            if (fresh.length > 3) break;
            const title = `Reminder from ${n.sender ?? "your Admin"}`;
            toast(title, {
                id: `reminder-${n.id}`,
                icon: <BellRing size={16} className="hq-brand-text" />,
                description: `${n.topic}: ${n.message}${n.due_on ? ` (due ${n.due_on})` : ""}`,
                duration: Infinity,
                closeButton: true,
                action: { label: "Mark done", onClick: () => markDone(n.id) },
            });
            if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
                const note = new Notification(title, { body: `${n.topic}: ${n.message}`, tag: `reminder-${n.id}` });
                note.onclick = () => {
                    window.focus();
                    note.close();
                };
            }
        }
        // The dashboard lists open reminders; refresh just that list.
        if (path.current.split("?")[0] === "/dashboard") router.reload({ only: ["managerReminders"] });
    }, [markDone, storageKey]);

    useEffect(() => {
        const timer = window.setInterval(() => void check(), POLL_MS);
        const wake = () => {
            if (document.visibilityState === "visible") void check();
        };
        document.addEventListener("visibilitychange", wake);
        window.addEventListener("focus", wake);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", wake);
            window.removeEventListener("focus", wake);
        };
    }, [check]);

    // Browsers only allow the permission prompt after the user interacts with the page.
    useEffect(() => {
        if (!("Notification" in window) || Notification.permission !== "default") return;
        const ask = () => void Notification.requestPermission();
        window.addEventListener("pointerdown", ask, { once: true });
        return () => window.removeEventListener("pointerdown", ask);
    }, []);

    // Check on load and after every page visit, so a reminder marked done on the dashboard leaves the bell at once.
    useEffect(() => {
        void check();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page.url]);

    const count = open.length;
    return (
        <Link
            href="/dashboard"
            className="hq-reminder-bell"
            aria-label={count ? `${count} open reminder${count > 1 ? "s" : ""} from your Admin` : "No open reminders"}
            title={count ? `${count} open reminder${count > 1 ? "s" : ""}` : "No open reminders"}
        >
            <BellRing size={18} aria-hidden="true" />
            {count > 0 && <span className="hq-reminder-count">{count > 9 ? "9+" : count}</span>}
        </Link>
    );
}
