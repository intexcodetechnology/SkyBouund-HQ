import { Link, usePage } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import PublicNavbar from '@/components/public-navbar';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const { theme } = usePage<{
        theme: { scope: 'public' | 'authenticated' };
    }>().props;
    const isPublic = theme.scope === 'public';
    return (
        <>
            {isPublic && <PublicNavbar />}
            <div
                className={`flex flex-col items-center justify-center gap-6 bg-background p-6 md:p-10 ${isPublic ? 'public-auth-layout' : 'min-h-svh'}`}
            >
                <div className="w-full max-w-sm">
                    <div className="flex flex-col gap-8">
                        <div className="flex flex-col items-center gap-4">
                            {!isPublic && (
                                <Link
                                    href={home()}
                                    className="flex flex-col items-center gap-2 font-medium"
                                >
                                    <div className="w-60 max-w-full">
                                        <AppLogo />
                                    </div>
                                    <span className="sr-only">{title}</span>
                                </Link>
                            )}
                            <div className="space-y-2 text-center">
                                <h1 className="text-xl font-medium">{title}</h1>
                                <p className="text-center text-sm text-muted-foreground">
                                    {description}
                                </p>
                            </div>
                        </div>
                        {children}
                    </div>
                </div>
            </div>
        </>
    );
}
