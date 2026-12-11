import { Link, usePage } from '@inertiajs/react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import AppLogo from '@/components/app-logo';
import '../../css/public-navbar.css';

const links = [
    { label: 'Home', href: '/' },
    { label: 'Features', href: '/#features' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Compare Plans', href: '/pricing#compare' },
    { label: 'FAQs', href: '/pricing#faq' },
];

export default function PublicNavbar() {
    const { url } = usePage();
    const path = url.split(/[?#]/)[0];
    const [hash, setHash] = useState(
        typeof window === 'undefined' ? '' : window.location.hash,
    );
    const [open, setOpen] = useState(false);
    const header = useRef<HTMLElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        setOpen(false);
        const sync = () => setHash(window.location.hash);
        sync();
        const frame = requestAnimationFrame(() => {
            const id = window.location.hash.slice(1);
            if (id)
                document.getElementById(id)?.scrollIntoView({ block: 'start' });
        });
        window.addEventListener('hashchange', sync);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('hashchange', sync);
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
    const current = (href: string) => {
        const [target, section = ''] = href.split('#');
        return path === target && hash === (section ? `#${section}` : '');
    };
    const menuLinks = () =>
        links.map(({ label, href }) => {
            const props = {
                className: 'public-navbar__link',
                'aria-current': current(href)
                    ? href.includes('#')
                        ? ('location' as const)
                        : ('page' as const)
                    : undefined,
                onClick: () => setOpen(false),
            };
            return href.includes('#') ? (
                <a key={href} href={href} {...props}>
                    {label}
                </a>
            ) : (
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
            <Link
                href="/pricing"
                className="public-navbar__cta"
                onClick={() => setOpen(false)}
            >
                Get Started
                <ArrowUpRight aria-hidden="true" />
            </Link>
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
