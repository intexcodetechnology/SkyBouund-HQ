import { usePage } from '@inertiajs/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { configureTheme, type ThemeContext } from '@/hooks/use-appearance';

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
    return <>{children}</>;
}
