import { usePage } from '@inertiajs/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { configureTheme, type ThemeContext } from '@/hooks/use-appearance';
import '../../css/public-background.css';

/** Outer layout shared by every page; public pages never inherit account appearance. */
export default function AppearanceLayout({
    children,
}: {
    children: ReactNode;
}) {
    const { theme } = usePage<{ theme: ThemeContext }>().props;
    useLayoutEffect(() => {
        configureTheme(theme);
    }, [theme.scope, theme.userId, theme.preference]);
    return theme.scope === 'public' ? (
        <div className="public-page-background">{children}</div>
    ) : (
        <>{children}</>
    );
}
