import { Link } from "@inertiajs/react";
import { useState, type ReactNode } from "react";
import "../../css/person-cards.css";

export type CardLine = {
    label: string;
    value: ReactNode;
    /** Show the value in the brand colour, like the counts on the card. */
    accent?: boolean;
};

function initials(name: string) {
    return (
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join("") || "?"
    );
}

/** The person's chosen avatar, or their initials. */
function CardAvatar({ name, src }: { name: string; src?: string | null }) {
    const [failed, setFailed] = useState(false);
    return (
        <span className="person-card-avatar" aria-hidden="true">
            {src && !failed ? (
                <img src={src} alt="" onError={() => setFailed(true)} />
            ) : (
                initials(name)
            )}
        </span>
    );
}

/** One person as a card: avatar, name, status, a few facts and the actions. */
export function PersonCard({
    name,
    avatar,
    href,
    status,
    tone = "ok",
    badge,
    lines,
    actions,
    buttons,
    menu,
    showAvatar = true,
}: {
    name: string;
    avatar?: string | null;
    /** Off for cards that are not about a person, such as subscription plans. */
    showAvatar?: boolean;
    href?: string;
    status: string;
    tone?: "ok" | "off" | "wait";
    badge?: ReactNode;
    lines: CardLine[];
    actions: ReactNode;
    /** Show the actions as full buttons, the first one as the main action. */
    buttons?: boolean;
    menu?: ReactNode;
}) {
    return (
        <li className="person-card" data-tone={tone}>
            <div className="person-card-head">
                {showAvatar && <CardAvatar name={name} src={avatar} />}
                <div className="min-w-0">
                    {href ? (
                        <Link href={href} className="person-card-name">
                            {name}
                        </Link>
                    ) : (
                        <span className="person-card-name">{name}</span>
                    )}
                    <span className="person-card-status">
                        {status}
                        {badge}
                    </span>
                </div>
                {menu && <div className="person-card-menu">{menu}</div>}
            </div>
            <dl className="person-card-lines">
                {lines.map((l) => (
                    <div key={l.label}>
                        <dt>{l.label}:</dt>
                        <dd data-accent={l.accent || undefined}>{l.value}</dd>
                    </div>
                ))}
            </dl>
            <div className="person-card-actions" data-buttons={buttons || undefined}>
                {actions}
            </div>
        </li>
    );
}

export function PersonCards({ children }: { children: ReactNode }) {
    return <ul className="person-cards">{children}</ul>;
}

/** An action in the card footer; `danger` for suspend or delete. */
export function CardAction({
    children,
    onClick,
    href,
    danger,
    label,
}: {
    children: ReactNode;
    onClick?: () => void;
    href?: string;
    danger?: boolean;
    label?: string;
}) {
    return href ? (
        <Link href={href} className="person-card-action" aria-label={label}>
            {children}
        </Link>
    ) : (
        <button
            type="button"
            className="person-card-action"
            data-danger={danger || undefined}
            onClick={onClick}
            aria-label={label}
        >
            {children}
        </button>
    );
}
