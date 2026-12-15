import { usePage } from '@inertiajs/react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { configureTheme, type ThemeContext } from '@/hooks/use-appearance';
import { usePublicScrollReveal } from '@/hooks/use-public-scroll-reveal';
import PublicFooter from '@/components/public-footer';
import { PublicCheckoutProvider } from '@/components/checkout-link';
import '../../css/public-background.css';

/** Outer layout shared by every page; public pages never inherit account appearance. */
export default function AppearanceLayout({
    children,
}: {
    children: ReactNode;
}) {
    const page = usePage<{ theme: ThemeContext }>();
    const { theme } = page.props;
    const publicRoot = useRef<HTMLDivElement>(null);
    const path = page.url.split(/[?#]/)[0];
    const showFooter = [
        '/',
        '/features',
        '/plans',
        '/terms',
        '/privacy',
        '/legal/terms',
        '/legal/privacy',
    ].includes(path);
    usePublicScrollReveal(
        publicRoot,
        theme.scope === 'public' ? page.url.split(/[?#]/)[0] : null,
    );
    useLayoutEffect(() => {
        configureTheme(theme);
    }, [theme.scope, theme.userId, theme.preference]);
    return theme.scope === 'public' ? (
        <PublicCheckoutProvider>
            <div ref={publicRoot} className="public-page-background">
                {children}
                {showFooter && <PublicFooter />}
            </div>
        </PublicCheckoutProvider>
    ) : (
        <>{children}</>
    );
}
