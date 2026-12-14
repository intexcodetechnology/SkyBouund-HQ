import { Link, usePage } from '@inertiajs/react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import AppLogo from '@/components/app-logo';
import '../../css/public-navbar.css';

const links = [
    { label: 'Home', href: '/' },
    { label: 'Features', href: '/features' },
    { label: 'Plans', href: '/plans' },
];

export default function PublicNavbar({
    onGetStarted,
    preparingCheckout = false,
}: { onGetStarted?: () => void; preparingCheckout?: boolean } = {}) {
    const { url } = usePage();
    const path = url.split(/[?#]/)[0];
    const [open, setOpen] = useState(false);
    const header = useRef<HTMLElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        setOpen(false);
        const frame = requestAnimationFrame(() => {
            const id = window.location.hash.slice(1);
            if (id)
                document.getElementById(id)?.scrollIntoView({ block: 'start' });
        });
        return () => {
            cancelAnimationFrame(frame);
        };
    }, [path]);
    useEffect(() => {
        if (!open) return;
        const key = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                toggle.current?.focus();
            }
        };
        const outside = (event: PointerEvent) => {
            if (!header.current?.contains(event.target as Node)) setOpen(false);
        };
        const desktop = window.matchMedia('(min-width: 1024px)');
        const resize = () => {
            if (desktop.matches) setOpen(false);
        };
        document.addEventListener('keydown', key);
        document.addEventListener('pointerdown', outside);
        desktop.addEventListener('change', resize);
        return () => {
            document.removeEventListener('keydown', key);
            document.removeEventListener('pointerdown', outside);
            desktop.removeEventListener('change', resize);
        };
    }, [open]);
    const menuLinks = () =>
        links.map(({ label, href }) => {
            const props = {
                className: 'public-navbar__link',
                'aria-current': path === href ? ('page' as const) : undefined,
                onClick: () => setOpen(false),
            };
            return (
                <Link key={href} href={href} {...props}>
                    {label}
                </Link>
            );
        });
    const actions = () => (
        <>
            <Link
                href="/login"
                className="public-navbar__login"
                aria-current={path === '/login' ? 'page' : undefined}
                onClick={() => setOpen(false)}
            >
                User Login
            </Link>
            {onGetStarted ? (
                <button
                    type="button"
                    className="public-navbar__cta"
                    disabled={preparingCheckout}
                    aria-busy={preparingCheckout}
                    onClick={() => {
                        setOpen(false);
                        onGetStarted();
                    }}
                >
                    {preparingCheckout ? 'Preparing checkout…' : 'Get Started'}
                    <ArrowUpRight aria-hidden="true" />
                </button>
            ) : (
                <Link
                    href="/plans"
                    className="public-navbar__cta"
                    onClick={() => setOpen(false)}
                >
                    Get Started
                    <ArrowUpRight aria-hidden="true" />
                </Link>
            )}
        </>
    );
    return (
        <header ref={header} className="public-navbar">
            <div className="public-navbar__bar public-container">
                <Link
                    href="/"
                    className="public-navbar__brand"
                    aria-label="SkyBound HQ home"
                    onClick={() => setOpen(false)}
                >
                    <AppLogo />
                    <span className="public-navbar__subtitle">
                        COMMAND CENTRE
                    </span>
                </Link>
                <nav
                    className="public-navbar__desktop"
                    aria-label="Public navigation"
                >
                    {menuLinks()}
                </nav>
                <div className="public-navbar__actions">{actions()}</div>
                <button
                    ref={toggle}
                    className="public-navbar__toggle"
                    type="button"
                    aria-label={open ? 'Close navigation' : 'Open navigation'}
                    aria-expanded={open}
                    aria-controls="public-mobile-navigation"
                    onClick={() => setOpen(!open)}
                >
                    {open ? (
                        <X aria-hidden="true" />
                    ) : (
                        <Menu aria-hidden="true" />
                    )}
                </button>
            </div>
            <div
                id="public-mobile-navigation"
                className="public-navbar__mobile"
                data-open={open}
                inert={!open}
                aria-hidden={!open}
            >
                <div className="public-navbar__mobile-inner">
                    <nav aria-label="Mobile public navigation">
                        {menuLinks()}
                        <div className="public-navbar__mobile-actions">
                            {actions()}
                        </div>
                    </nav>
                </div>
            </div>
        </header>
    );
}
