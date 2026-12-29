import { router } from "@inertiajs/react";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";

export type Timer = {
    /** Identifies this opening of the page, so the server can ignore a leave from before a refresh. */
    view: string;
    seconds: number;
};

function xsrf() {
    return decodeURIComponent(
        document.cookie
            .split("; ")
            .find((c) => c.startsWith("XSRF-TOKEN="))
            ?.slice(11) ?? "",
    );
}

const clock = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

/** Counts down the payment, and cancels it when the page is closed or left. */
export default function CheckoutTimer({
    orderId,
    timer,
    onLeave,
}: {
    orderId: string;
    timer: Timer;
    /** Asks before a link leaves the page; must stay the same function between renders. */
    onLeave: (proceed: () => void) => void;
}) {
    const [left, setLeft] = useState(timer.seconds);

    useEffect(() => {
        const end = Date.now() + timer.seconds * 1000;
        const tick = () => {
            const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            setLeft(seconds);
            if (seconds > 0) return;
            clearInterval(interval);
            // The server cancels the payment and the page explains why.
            router.visit(`/checkout/${orderId}`, { replace: true });
        };
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [orderId, timer]);

    useEffect(() => {
        const page = `/checkout/${orderId}`;
        let gone = false;
        let restoring = false;
        const leave = (final: boolean) => {
            if (gone) return;
            gone = true;
            // keepalive lets the request finish after the tab is closed.
            void fetch(`${page}/leave`, {
                method: "POST",
                credentials: "same-origin",
                keepalive: true,
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-XSRF-TOKEN": xsrf(),
                },
                body: JSON.stringify({ view: timer.view, final }),
            }).catch(() => undefined);
        };
        const outside = (path: string) => path !== page && !path.startsWith(`${page}/`);
        // Closing the tab and refreshing look the same here, so the server waits a moment for a refresh.
        const hide = () => leave(false);
        const show = (event: PageTransitionEvent) => {
            if (!event.persisted) return;
            restoring = true;
            window.location.reload();
        };
        // The browser shows its own "Leave site?" question; its wording cannot be changed.
        const ask = (event: BeforeUnloadEvent) => {
            if (!gone && !restoring) event.preventDefault();
        };
        const back = () => {
            if (outside(window.location.pathname)) leave(true);
        };
        const stop = router.on("before", (event) => {
            const { url, prefetch } = event.detail.visit;
            if (gone || prefetch || !outside(url.pathname)) return;
            event.preventDefault();
            onLeave(() => {
                leave(true);
                router.visit(url);
            });
        });
        window.addEventListener("beforeunload", ask);
        window.addEventListener("pagehide", hide);
        window.addEventListener("pageshow", show);
        window.addEventListener("popstate", back);
        return () => {
            stop();
            window.removeEventListener("beforeunload", ask);
            window.removeEventListener("pagehide", hide);
            window.removeEventListener("pageshow", show);
            window.removeEventListener("popstate", back);
        };
    }, [orderId, timer.view, onLeave]);

    return (
        <div className="checkout-timer" data-urgent={left <= 60 || undefined}>
            <Clock size={18} aria-hidden="true" />
            <p>
                <span>
                    Complete your payment in{" "}
                    <strong role="timer">{clock(left)}</strong>
                </span>
                <small>
                    The payment is cancelled if the time runs out or you close or leave this page.
                </small>
            </p>
        </div>
    );
}
