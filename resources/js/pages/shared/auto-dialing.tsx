import { Head, router, usePage } from "@inertiajs/react";
import {
    BedDouble,
    Check,
    Clock,
    GlassWater,
    IdCard,
    ImageIcon,
    ListOrdered,
    MessageCircle,
    Package,
    PackageOpen,
    PhoneCall,
    Pause,
    Play,
    Share2,
    ShieldAlert,
    Snowflake,
    UserRoundSearch,
    Wind,
    type LucideIcon,
    CheckCheck,
    X,
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { DialerCustomerForm } from "@/components/dialer-customer-form";
import { Panel, Empty } from "@/components/workspace";
import type { Customer } from "@/pages/shared/customers";
import type { WhatsAppTemplate } from "@/components/task-tools";
import type { Product } from "@/pages/shared/products";

/** Seconds the dialer waits on each customer before moving on. */
const RING_DEFAULT = 30;
const RING_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120];
const RING_STORAGE_KEY = "skybound.autodial.seconds";

function storedRingSeconds() {
    if (typeof window === "undefined") return RING_DEFAULT;
    const saved = Number(window.localStorage.getItem(RING_STORAGE_KEY));
    return RING_CHOICES.includes(saved) ? saved : RING_DEFAULT;
}

type CallState = "idle" | "calling" | "done" | "missed" | "skipped";
type DialerState = "ready" | "running" | "paused" | "finished";

const CALL_LABEL: Record<CallState, string> = {
    idle: "Not contacted",
    calling: "Calling...",
    done: "Called",
    missed: "No answer",
    skipped: "Skipped",
};
const DIALER_LABEL: Record<DialerState, string> = {
    ready: "Ready",
    running: "Call Active",
    paused: "Paused",
    finished: "Finished",
};

function categoryIcon(name: string): LucideIcon {
    const key = name.toLowerCase();
    if (key.includes("udara") || key.includes("air purifier")) return Wind;
    if (key.includes("aircond") || key.includes("air cond")) return Snowflake;
    if (key.includes("air") || key.includes("water")) return GlassWater;
    if (key.includes("mattress") || key.includes("tilam")) return BedDouble;
    return Package;
}

function money(product: Product) {
    const currency = product.currency === "MYR" ? "RM" : product.currency;
    return `${currency} ${product.monthly_price} / month`;
}

/**
 * Tells the server how a dialled call ended, so the agent's Admin sees who was
 * already tried. Sent in the background; a failure never interrupts calling.
 */
function logAttempt(customerId: string, result: "answered" | "no_answer" | "skipped") {
    const token = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.slice("XSRF-TOKEN=".length);
    void fetch("/auto-dialing/attempts", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest",
            ...(token ? { "X-XSRF-TOKEN": decodeURIComponent(token) } : {}),
        },
        body: JSON.stringify({ customer_id: customerId, result }),
    }).catch(() => undefined);
}

/** Seconds left on the live call, as "0:23". */
function clock(total: number) {
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Fixed, decorative bar heights for the idle call-history waveform.
const WAVE = [
    0.9, 1.4, 2.2, 1.6, 2.8, 3.4, 2.4, 1.8, 2.9, 3.8, 3.1, 2.2, 1.5, 2.4, 3.2, 2.6, 1.7, 2.8, 3.6,
    2.7, 1.9, 1.3, 2.1, 2.9, 2.3, 1.6, 1.2, 1.8, 1.4, 0.9,
];

/** The catalogue picture of a product, or a clear note that it has none. */
function ProductPicture({ product }: { product: Product }) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const url = product.image_url;
    return (
        <div className="hq-dial-picture">
            {url && failedUrl !== url ? (
                <img key={url} src={url} alt={product.name} onError={() => setFailedUrl(url)} />
            ) : (
                <span>
                    <ImageIcon size={22} aria-hidden="true" />
                    {url ? "Picture could not be loaded" : "No product picture yet"}
                </span>
            )}
        </div>
    );
}

export default function AutoDialing({
    customers,
    selected: loaded,
    products,
    whatsapp,
    outcomes,
    callingPreferences,
    askPermission = true,
    showCallStats = false,
}: {
    customers: Customer[];
    selected: Customer | null;
    products: Product[];
    whatsapp: WhatsAppTemplate;
    outcomes: Record<string, string>;
    callingPreferences?: {
        start: string;
        end: string;
        retry_minutes: number;
        max_attempts: number;
    };
    /** Ask to confirm contact permission before WhatsApp can be opened. */
    askPermission?: boolean;
    /** Show the running totals of this calling session above the queue. */
    showCallStats?: boolean;
}) {
    /* ---------- Open customer ---------- */
    // The queue already carries full profiles, so opening one is instant. The
    // server copy is used when it is newer or the customer is not in the queue.
    const [openId, setOpenId] = useState(loaded?.id ?? null);
    const queued = customers.find((c) => c.id === openId) ?? null;
    const selected =
        loaded?.id === openId && loaded.version >= (queued?.version ?? 0) ? loaded : queued;

    function openCustomer(id: string) {
        if (id === openId) return;
        setOpenId(id);
        // In the background: record the view and refresh this profile.
        router.get(
            "/auto-dialing",
            { customer: id },
            {
                only: ["selected"],
                async: true,
                showProgress: false,
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    }

    /* ---------- Call queue ---------- */
    const [calls, setCalls] = useState<Record<string, CallState>>({});
    const [current, setCurrent] = useState(-1);
    const [dialer, setDialer] = useState<DialerState>("ready");
    // How long each call rings before moving on; the agent's choice is remembered.
    const [ringSeconds, setRingSeconds] = useState(storedRingSeconds);
    const [seconds, setSeconds] = useState(ringSeconds);
    function chooseRingSeconds(value: number) {
        setRingSeconds(value);
        window.localStorage.setItem(RING_STORAGE_KEY, String(value));
        // A paused call keeps its remaining time; the new length applies next.
        if (dialer !== "paused") setSeconds(value);
    }
    // Customers the agent has ticked for auto-dialing (all callable by default).
    const callable = customers.filter((c) => !c.do_not_call);
    const [picked, setPicked] = useState<string[]>(() => callable.map((c) => c.id));

    function togglePick(id: string) {
        setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    }

    // Only ticked customers are dialled; Do Not Call customers never are.
    function nextDialable(from: number) {
        for (let i = from; i < customers.length; i++) {
            const c = customers[i];
            if (!c.do_not_call && picked.includes(c.id)) return i;
        }
        return -1;
    }
    function dial(index: number) {
        if (index === -1) {
            setCurrent(-1);
            setDialer("finished");
            setSeconds(ringSeconds);
            return;
        }
        setCurrent(index);
        setSeconds(ringSeconds);
        setCalls((c) => ({ ...c, [customers[index].id]: "calling" }));
        // Show the customer being called in the Customer Information panel.
        openCustomer(customers[index].id);
    }
    function leaveCurrent(outcome: CallState) {
        const customer = customers[current];
        if (!customer) return;
        setCalls((c) => ({ ...c, [customer.id]: outcome }));
        if (outcome === "missed") logAttempt(customer.id, "no_answer");
        if (outcome === "skipped") logAttempt(customer.id, "skipped");
    }
    function start() {
        if (dialer === "paused" && current !== -1) {
            setDialer("running");
            return;
        }
        const first = nextDialable(0);
        if (first === -1) return;
        setCalls({});
        setDialer("running");
        dial(first);
    }
    function pause() {
        setDialer("paused");
    }
    // Call one chosen customer right away, then carry on down the queue.
    function callNow(index: number) {
        const customer = customers[index];
        if (!customer || customer.do_not_call) return;
        if (current !== -1 && current !== index) leaveCurrent("skipped");
        if (!picked.includes(customer.id)) {
            setPicked((ids) => [...ids, customer.id]);
        }
        setDialer("running");
        dial(index);
    }

    // Count down while running; on timeout mark the call missed and move on.
    useEffect(() => {
        if (dialer !== "running") return;
        const timer = window.setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
        return () => window.clearInterval(timer);
    }, [dialer]);
    useEffect(() => {
        if (dialer !== "running" || seconds > 0) return;
        leaveCurrent("missed");
        dial(nextDialable(current + 1));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seconds, dialer]);

    // After talking to a customer: mark them called and ring the next one.
    function proceedNext() {
        const at = customers.findIndex((c) => c.id === selected?.id);
        const from = Math.max(current, at);
        const customer = customers[from];
        if (customer) {
            setCalls((c) => ({ ...c, [customer.id]: "done" }));
            // Only a customer the dialer actually rang counts as a call answered.
            if (from === current && !customer.do_not_call) logAttempt(customer.id, "answered");
        }
        const next = nextDialable(from + 1);
        if (next !== -1) setDialer("running");
        dial(next);
    }

    /* ---------- Product + WhatsApp ---------- */
    const categories = [...new Set(products.map((p) => p.category.name))];
    const [category, setCategory] = useState(categories[0] ?? "");
    const models = products.filter((p) => p.category.name === category);
    const [modelId, setModelId] = useState("");
    const product = models.find((p) => p.id === modelId) ?? models[0];

    // This page stays open for long shifts: pick up template edits made on
    // Catalogue & Template when the agent comes back to this tab.
    useEffect(() => {
        const refresh = () =>
            router.reload({ only: ["whatsapp"], async: true, showProgress: false });
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, []);

    // Templates from workspace settings may use {{ customer_name }} style fields.
    const { auth } = usePage<{ auth: { user: { name: string } } }>().props;
    const [templateId, setTemplateId] = useState("");
    const templateBody =
        whatsapp.templates?.find((t) => t.id === templateId)?.body ?? whatsapp.body;
    // The message is the template and nothing else, so it matches the preview on
    // Catalogue & Template. A details line is left out when the product has none.
    const generated = (
        product?.description
            ? templateBody
            : templateBody.replace(/^[^\p{L}\p{N}{}\n]*\{\{\s*product_details\s*\}\}[^\S\n]*\n?/gmu, "")
    )
        .replace(
            /\{\{\s*(customer_name|product_name|product_price|product_details|agent_name)\s*\}\}/g,
            (_, key: string) =>
                ({
                customer_name: selected?.display_name ?? "Customer",
                product_name: product?.name ?? "Product",
                product_price: product ? money(product) : "",
                product_details: product?.description ?? "",
                agent_name: auth.user.name,
            })[key] ?? "",
        )
        .trimEnd();
    // Agents may reword the message; a new customer, product or template starts
    // a fresh draft, so one customer's name is never sent to another.
    const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);
    const draftKey = [selected?.id, product?.id, templateId].join(":");
    const message = draft?.key === draftKey ? draft.text : generated;
    const waPhone = selected?.phone.replace(/\D/g, "");
    const [communicationConfirmed, setCommunicationConfirmed] = useState(false);
    useEffect(() => setCommunicationConfirmed(false), [draftKey]);
    const canSend = Boolean(
        selected &&
        waPhone &&
        !selected.do_not_call &&
        (communicationConfirmed || !askPermission),
    );

    // WhatsApp links can only prefill text, so the product picture is loaded ahead of
    // time: Send copies it to the clipboard (paste it into the chat), and devices that
    // can share files send the picture and message together.
    const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
    const [pictureNote, setPictureNote] = useState("");
    const imageUrl = product?.image_url ?? null;
    useEffect(() => {
        setPictureNote("");
        if (!imageUrl) {
            setPicture(null);
            return;
        }
        let live = true;
        fetch(imageUrl, { credentials: "same-origin" })
            .then((r) => (r.ok ? r.blob() : Promise.reject()))
            .then((blob) => {
                if (live)
                    setPicture({
                        url: imageUrl,
                        file: new File([blob], `${product?.model_code ?? "product"}.png`, {
                            type: "image/png",
                        }),
                    });
            })
            .catch(() => live && setPicture(null));
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [imageUrl]);
    const pictureFile = picture?.url === imageUrl ? picture.file : null;
    const canShareFiles =
        pictureFile !== null &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [pictureFile] });
    function copyPicture() {
        if (!pictureFile) return;
        if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
            setPictureNote("Your browser cannot copy pictures. Use Download picture and attach it in WhatsApp.");
            return;
        }
        navigator.clipboard
            .write([new ClipboardItem({ "image/png": pictureFile })])
            .then(() =>
                setPictureNote("Picture copied. In the WhatsApp chat, press Ctrl+V (or paste) to attach it, then send."),
            )
            .catch(() =>
                setPictureNote("The picture could not be copied. Use Download picture and attach it in WhatsApp."),
            );
    }
    async function sharePictureAndMessage() {
        if (!pictureFile) return;
        try {
            await navigator.share({ files: [pictureFile], text: message });
        } catch {
            // The agent closed the share sheet; nothing to do.
        }
    }

    const liveId = current === -1 ? null : customers[current]?.id;

    // This session's list: everyone ticked, plus anyone already called and then unticked.
    // The customer being rung still counts as remaining until the call ends.
    const listed = callable.filter(
        (c) => picked.includes(c.id) || (calls[c.id] ?? "idle") !== "idle",
    );
    const ended = (state: CallState) => listed.filter((c) => calls[c.id] === state).length;
    const answered = ended("done");
    const missed = ended("missed");
    const skipped = ended("skipped");
    const callStats = [
        { key: "listed", label: "In List", value: listed.length },
        { key: "answered", label: "Answered", value: answered },
        {
            key: "missed",
            label: "Not Answered",
            value: missed,
            note: skipped > 0 ? `+ ${skipped} skipped` : undefined,
        },
        {
            key: "remaining",
            label: "Remaining Calls",
            value: listed.length - answered - missed - skipped,
        },
    ];

    return (
        <>
            <Head title="Auto Dialing" />
            <div className="hq-line-status">
                <span className="hq-line-led" aria-hidden="true">
                    <ShieldAlert size={17} />
                </span>
                <p>
                    <strong>Telephony not connected.</strong> The queue walks through customers on a{" "}
                    {ringSeconds}-second timer, but no real calls are placed until Asterisk / SIP.js
                    is connected.
                </p>
            </div>

            {callingPreferences && (
                <p className="hq-subtitle">
                    Manual calling preferences: {callingPreferences.start}–{callingPreferences.end}{" "}
                    · Retry after {callingPreferences.retry_minutes} minutes · Up to{" "}
                    {callingPreferences.max_attempts} attempts. Automatic enforcement remains
                    pending telephony integration. Do Not Call restrictions always apply.
                </p>
            )}

            {showCallStats && (
                <dl className="hq-dial-stats" aria-label="Calling progress">
                    {callStats.map((stat) => (
                        <div key={stat.key} data-stat={stat.key}>
                            <dt>{stat.label}</dt>
                            <dd>
                                {stat.value}
                                {stat.note && <small>{stat.note}</small>}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}

            <div className="hq-dial-grid">
                {/* ---------- Call Queue ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <ListOrdered size={18} /> Call Queue
                        </h2>
                        <span className="hq-dial-pill" data-state={dialer}>
                            {DIALER_LABEL[dialer]}
                        </span>
                    </header>
                    <p className="hq-dial-intro">
                        Tick the customers you want to call, or press the phone button to call one
                        now. Click a name to view their details.
                    </p>
                    {callable.length > 0 && (
                        <div className="hq-dial-pickbar">
                            <span>
                                <b>{picked.length}</b> of {callable.length} selected to call
                            </span>
                            <span>
                                <button
                                    type="button"
                                    onClick={() => setPicked(callable.map((c) => c.id))}
                                >
                                    <CheckCheck aria-hidden="true" />
                                    Select All
                                </button>
                                <button type="button" onClick={() => setPicked([])}>
                                    <X aria-hidden="true" />
                                    Clear
                                </button>
                            </span>
                        </div>
                    )}
                    {customers.length > 0 ? (
                        <ol className="hq-dial-queue">
                            {customers.map((customer, index) => {
                                const state = customer.do_not_call
                                    ? null
                                    : (calls[customer.id] ?? "idle");
                                return (
                                    <li
                                        key={customer.id}
                                        className="hq-dial-row"
                                        data-active={index === current}
                                        data-open={selected?.id === customer.id}
                                        data-picked={picked.includes(customer.id)}
                                    >
                                        <input
                                            type="checkbox"
                                            className="hq-dial-check"
                                            aria-label={`Include ${customer.display_name} in auto-dial`}
                                            checked={picked.includes(customer.id)}
                                            disabled={customer.do_not_call}
                                            onChange={() => togglePick(customer.id)}
                                        />
                                        <button
                                            type="button"
                                            className="hq-dial-open"
                                            onClick={() => openCustomer(customer.id)}
                                        >
                                            <span className="hq-dial-num">{index + 1}</span>
                                            <span className="hq-dial-who">
                                                {customer.id === liveId && (
                                                    <span
                                                        className="hq-dial-clock"
                                                        data-state={dialer}
                                                        role="timer"
                                                        aria-label={`${seconds} seconds left on this call`}
                                                    >
                                                        {clock(seconds)}
                                                    </span>
                                                )}
                                                <strong>{customer.display_name}</strong>
                                                <small className="hq-mono">{customer.phone}</small>
                                            </span>
                                        </button>
                                        {/* Not called yet needs no badge; the name keeps the room. */}
                                        {state === "idle" ? (
                                            <span aria-hidden="true" />
                                        ) : (
                                            <span
                                                className="hq-dial-status"
                                                data-state={state ?? "dnc"}
                                            >
                                                {state ? CALL_LABEL[state] : "Do not call"}
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            className="hq-dial-call"
                                            aria-label={`Call ${customer.display_name} now`}
                                            title="Call Now"
                                            disabled={
                                                customer.do_not_call ||
                                                (index === current && dialer === "running")
                                            }
                                            onClick={() => callNow(index)}
                                        >
                                            <PhoneCall size={14} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : (
                        <Empty>No customers in the queue.</Empty>
                    )}

                    <div className="hq-dial-controls">
                        <div className="hq-dial-timer">
                            <span>
                                <Clock size={14} /> Auto-Dial Timer:
                            </span>
                            <span className="hq-dial-timer-right">
                                <select
                                    aria-label="Seconds before moving to the next customer"
                                    value={ringSeconds}
                                    disabled={dialer === "running"}
                                    title={
                                        dialer === "running"
                                            ? "Pause to change the timer"
                                            : undefined
                                    }
                                    onChange={(e) => chooseRingSeconds(Number(e.target.value))}
                                >
                                    {RING_CHOICES.map((n) => (
                                        <option key={n} value={n}>
                                            {n}s{n === RING_DEFAULT ? " (default)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                className="hq-dial-btn"
                                disabled={dialer === "running" || nextDialable(0) === -1}
                                onClick={start}
                            >
                                <Play size={15} fill="currentColor" />
                                {dialer === "paused" ? "Resume" : "Start Auto Call"}
                            </Button>
                            <Button
                                variant="secondary"
                                className="hq-dial-btn"
                                disabled={dialer !== "running"}
                                onClick={pause}
                            >
                                <Pause size={15} fill="currentColor" />
                                Pause
                            </Button>
                        </div>
                        {callable.length > 0 && picked.length === 0 && (
                            <p className="hq-dial-hint text-center">
                                Tick at least one customer to start auto-dial.
                            </p>
                        )}
                        <p className="hq-dial-foot">
                            * Auto-dial moves to the next customer after {ringSeconds}s with no
                            answer. Use Proceed Next Call to move on sooner.
                        </p>
                    </div>
                </section>

                {/* ---------- Customer Information ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <IdCard size={18} /> Customer Information
                        </h2>
                        <span className="hq-dial-pill" data-state={selected ? "running" : "ready"}>
                            {selected ? "Details Active" : "No Active Call"}
                        </span>
                    </header>
                    {selected ? (
                        <DialerCustomerForm
                            key={`${selected.id}:${selected.version}`}
                            customer={selected}
                            outcomes={outcomes}
                            live={selected.id === liveId}
                            canProceed={customers.length > 0}
                            onProceed={proceedNext}
                        />
                    ) : (
                        <div className="hq-dial-empty">
                            <span aria-hidden="true">
                                <UserRoundSearch size={26} />
                            </span>
                            <p>
                                The customer's full details appear here automatically when the
                                customer <b>answers the call</b> or the agent{" "}
                                <b>clicks a customer's name</b> in the call queue.
                            </p>
                        </div>
                    )}
                </section>

                {/* ---------- Product Recommendations ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <PackageOpen size={18} /> Product Recommendations
                        </h2>
                        <span className="hq-dial-pill" data-state="gold">
                            WhatsApp Ready
                        </span>
                    </header>
                    <p className="hq-dial-intro">
                        Choose a product category and model. Its picture is attached to the WhatsApp
                        message, and its details fill the template.
                    </p>

                    <h3 className="hq-dial-step">1. Choose Product Category</h3>
                    {categories.length > 0 ? (
                        <div className="hq-dial-cats">
                            {categories.map((name) => {
                                const Icon = categoryIcon(name);
                                return (
                                    <button
                                        type="button"
                                        key={name}
                                        aria-pressed={name === category}
                                        onClick={() => {
                                            setCategory(name);
                                            setModelId("");
                                        }}
                                    >
                                        <Icon size={15} />
                                        {name}
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <Empty>No active products in the catalog.</Empty>
                    )}

                    {product && (
                        <>
                            <h3 className="hq-dial-step">2. Choose Specific Model</h3>
                            <select
                                aria-label="Select a specific model"
                                className="hq-dial-select"
                                value={product.id}
                                onChange={(e) => setModelId(e.target.value)}
                            >
                                {models.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} - ({money(p)})
                                    </option>
                                ))}
                            </select>
                            <div className="hq-dial-product">
                                <ProductPicture product={product} />
                                <div>
                                    <strong>{product.name}</strong>
                                    <b>{money(product)}</b>
                                    {product.description && <p>{product.description}</p>}
                                </div>
                            </div>
                        </>
                    )}

                    {askPermission && (
                        <div className="hq-dial-wa-head">
                            <h3 className="hq-dial-step">WhatsApp Message</h3>
                            <label className="my-3 flex items-start gap-2">
                                <input
                                    type="checkbox"
                                    checked={communicationConfirmed}
                                    onChange={(event) =>
                                        setCommunicationConfirmed(event.target.checked)
                                    }
                                />
                                I have confirmed permission to contact this customer. Opening WhatsApp
                                prepares the message for review.
                            </label>
                            <small>Auto-generated</small>
                        </div>
                    )}
                    <label htmlFor="wa-template" className="hq-dial-label">
                        Choose WhatsApp Template
                    </label>
                    <select
                        id="wa-template"
                        className="hq-dial-select"
                        value={templateId}
                        onChange={(e) => setTemplateId(e.target.value)}
                    >
                        <option value="">1. WhatsApp Follow-up Template</option>
                        {whatsapp.templates?.map((t, i) => (
                            <option key={t.id} value={t.id}>
                                {i + 2}. {t.title}
                            </option>
                        ))}
                    </select>
                    <p className="hq-dial-hint">
                        Click the text in the preview to change the wording before sending.
                    </p>
                    {/* Laid out like the preview on Catalogue & Template: picture, then the message. */}
                    <div className="hq-wa-preview hq-dial-preview">
                        <span className="hq-wa-preview-label">Preview</span>
                        <div className="hq-wa-bubble">
                            {product && <ProductPicture product={product} />}
                            <textarea
                                aria-label="WhatsApp message"
                                className="hq-dial-message"
                                rows={7}
                                value={message}
                                onChange={(e) => setDraft({ key: draftKey, text: e.target.value })}
                            />
                            <small aria-hidden="true">
                                <Check size={11} />
                                <Check size={11} className="-ml-1.5" />
                            </small>
                        </div>
                    </div>

                    {product && !product.image_url && (
                        <p className="hq-dial-hint mb-4">
                            {product.name} has no picture, so only the text is sent. Add one in the
                            Product Catalog to show it here.
                        </p>
                    )}
                    {product?.image_url && (
                        <div className="hq-dial-attachment">
                            <div>
                                <strong>Product picture included</strong>
                                <span>
                                    {pictureFile
                                        ? "It is copied when you press Send. Paste it into the WhatsApp chat."
                                        : "Loading picture…"}
                                </span>
                                {pictureFile && (
                                    <a
                                        href={product.image_url}
                                        download={`${product.model_code}.png`}
                                    >
                                        Download picture
                                    </a>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="hq-dial-send">
                        {canSend ? (
                            <>
                                <Button asChild className="hq-dial-btn w-full">
                                    <a
                                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={copyPicture}
                                    >
                                        <MessageCircle size={17} />
                                        {pictureFile
                                            ? "Copy Picture & Open WhatsApp"
                                            : "Send Directly to WhatsApp"}
                                    </a>
                                </Button>
                                {canShareFiles && (
                                    <Button
                                        variant="outline"
                                        className="hq-dial-btn w-full"
                                        onClick={sharePictureAndMessage}
                                    >
                                        <Share2 size={17} />
                                        Share Picture & Message
                                    </Button>
                                )}
                                {pictureNote && (
                                    <p role="status" className="hq-dial-hint text-center">
                                        {pictureNote}
                                    </p>
                                )}
                            </>
                        ) : (
                            <>
                                <Button className="hq-dial-btn w-full" disabled>
                                    <MessageCircle size={17} />
                                    Send Directly to WhatsApp
                                </Button>
                                <p className="hq-dial-hint text-center">
                                    {selected?.do_not_call
                                        ? "This customer is marked Do Not Call."
                                        : selected && waPhone
                                          ? "Tick the contact permission box above first."
                                          : "Select a customer from the call queue first."}
                                </p>
                            </>
                        )}
                    </div>
                </section>
            </div>

            <Panel title="Call History">
                <Empty>
                    <div className="hq-wave" aria-hidden="true">
                        {WAVE.map((h, i) => (
                            <span
                                key={i}
                                style={
                                    {
                                        "--i": i,
                                        "--h": h,
                                    } as CSSProperties
                                }
                            />
                        ))}
                    </div>
                    No calling service is connected. Call history will appear here after the
                    telephony integration is implemented.
                </Empty>
            </Panel>
        </>
    );
}
