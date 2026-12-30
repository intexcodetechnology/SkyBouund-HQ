import { Link, router } from '@inertiajs/react';
import {
    CircleAlert,
    CircleCheck,
    Info,
    X,
    Check,
    Pencil,
    ArrowRight,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/popup.css';

type Action = { label: string; url: string };
type Flash = {
    success?: string | null;
    error?: string | null;
    title?: string | null;
    action?: Action | null;
};
export type Popup = {
    kind: 'success' | 'error' | 'info';
    title: string;
    message: string;
    errors?: string[];
    action?: Action;
};

/** Sign-in and marketing pages keep their own inline messages. */
function isGuestPage(component: string) {
    return (
        component.startsWith('auth/') ||
        component.startsWith('public/') ||
        component === 'welcome'
    );
}

const HTTP_MESSAGES: Record<number, Omit<Popup, 'kind'>> = {
    403: {
        title: 'Not allowed',
        message:
            'Your role does not have permission to do this. Ask an administrator if you need access.',
    },
    404: {
        title: 'Record not found',
        message:
            'It may have been deleted or moved to another branch. Reload the page and try again.',
    },
    419: {
        title: 'Session expired',
        message:
            'Your session timed out for security. Reload the page, then try again.',
    },
    429: {
        title: 'Too many attempts',
        message: 'Please wait a minute before trying again.',
    },
};

const AUTO_CLOSE_MS = 4000;
const POPUP_EVENT = 'hq:popup';

/**
 * Show the system popup from code that does not go through an Inertia visit,
 * such as JSON fetch requests (for example the customer import).
 */
export function showSystemPopup(popup: Popup) {
    window.dispatchEvent(
        new CustomEvent<Popup>(POPUP_EVENT, { detail: popup }),
    );
}

/**
 * One popup for the whole system: confirms saved changes and explains
 * failed ones. Driven by Inertia visit events, so pages need no wiring.
 */
export function SystemPopup() {
    const [popup, setPopup] = useState<Popup | null>(null);
    const component = useRef('');
    const method = useRef('get');

    useEffect(() => {
        const off = [
            router.on('navigate', (event) => {
                component.current = event.detail.page.component;
            }),
            router.on('start', (event) => {
                method.current = event.detail.visit.method;
            }),
            router.on('success', (event) => {
                const page = event.detail.page;
                component.current = page.component;
                const flash = (page.props as { flash?: Flash }).flash;
                if (!flash || isGuestPage(page.component)) return;
                if (flash.error) {
                    setPopup({
                        kind: 'error',
                        title: flash.title ?? 'Action failed',
                        message: flash.error,
                    });
                } else if (flash.success) {
                    const here = page.url.split('?')[0];
                    setPopup({
                        kind: 'success',
                        title: flash.title ?? 'Saved successfully',
                        message: flash.success,
                        // No point linking to the page the user is already on.
                        action:
                            flash.action && flash.action.url !== here
                                ? flash.action
                                : undefined,
                    });
                }
            }),
            router.on('error', (event) => {
                if (
                    method.current === 'get' ||
                    isGuestPage(component.current)
                ) {
                    return;
                }
                const errors = [
                    ...new Set(
                        Object.values(event.detail.errors).flat().map(String),
                    ),
                ];
                setPopup({
                    kind: 'error',
                    title: 'Changes not saved',
                    message:
                        errors.length > 1
                            ? 'Please fix the following and try again.'
                            : 'Please fix this and try again.',
                    errors,
                });
            }),
            router.on('httpException', (event) => {
                const status = event.detail.response.status;
                const known = HTTP_MESSAGES[status];
                // Keep Laravel's detailed error page during local development.
                const serverError = status >= 500 && import.meta.env.PROD;
                if (!known && !serverError) return;
                event.preventDefault();
                setPopup({
                    kind: 'error',
                    ...(known ?? {
                        title: 'Something went wrong',
                        message:
                            'The server could not complete this request. Nothing was changed. Please try again shortly.',
                    }),
                });
            }),
            router.on('networkError', (event) => {
                event.preventDefault();
                setPopup({
                    kind: 'error',
                    title: 'Connection problem',
                    message:
                        'We could not reach SkyBound HQ. Check your internet connection and try again.',
                });
            }),
        ];
        const manual = (event: Event) =>
            setPopup((event as CustomEvent<Popup>).detail);
        window.addEventListener(POPUP_EVENT, manual);
        off.push(() => window.removeEventListener(POPUP_EVENT, manual));
        return () => off.forEach((stop) => stop());
    }, []);

    // Plain confirmations close themselves; anything needing attention stays.
    useEffect(() => {
        if (popup?.kind !== 'success' || popup.action) return;
        const timer = setTimeout(() => setPopup(null), AUTO_CLOSE_MS);
        return () => clearTimeout(timer);
    }, [popup]);

    const Icon =
        popup?.kind === 'success'
            ? CircleCheck
            : popup?.kind === 'info'
              ? Info
              : CircleAlert;

    return (
        <Dialog
            open={popup !== null}
            onOpenChange={(open) => !open && setPopup(null)}
        >
            <DialogContent className="hq-popup" data-kind={popup?.kind}>
                {popup && (
                    <>
                        <DialogHeader className="hq-popup-header">
                            <span className="hq-popup-icon" aria-hidden="true">
                                <Icon size={30} />
                            </span>
                            <DialogTitle>{popup.title}</DialogTitle>
                            <DialogDescription>
                                {popup.message}
                            </DialogDescription>
                        </DialogHeader>
                        {popup.errors && popup.errors.length > 0 && (
                            <ul className="hq-popup-errors">
                                {popup.errors.map((message) => (
                                    <li key={message}>{message}</li>
                                ))}
                            </ul>
                        )}
                        <div className="hq-popup-footer">
                            {popup.kind === 'error' ? (
                                <Button
                                    className="min-w-[110px]"
                                    onClick={() => setPopup(null)}
                                >
                                    {popup.errors ? (
                                        <Pencil aria-hidden="true" />
                                    ) : (
                                        <X aria-hidden="true" />
                                    )}
                                    {popup.errors ? 'Review Form' : 'Close'}
                                </Button>
                            ) : popup.action ? (
                                <>
                                    <Button
                                        variant="outline"
                                        onClick={() => setPopup(null)}
                                    >
                                        <X aria-hidden="true" />
                                        Close
                                    </Button>
                                    <Button asChild className="min-w-[110px]">
                                        <Link
                                            href={popup.action.url}
                                            onClick={() => setPopup(null)}
                                        >
                                            {popup.action.label}
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    className="min-w-[110px]"
                                    onClick={() => setPopup(null)}
                                >
                                    <Check aria-hidden="true" />
                                    OK
                                </Button>
                            )}
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
