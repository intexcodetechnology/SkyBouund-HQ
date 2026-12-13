import { usePage } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import type { AuthLayoutProps } from '@/types';
import '../../../css/recovery.css';

export default function RecoveryLayout({ children, title, description }: AuthLayoutProps) {
    const { component } = usePage();
    const forgot = component === 'auth/forgot-password';
    return (
        <main className="recovery-layout">
            <div className="recovery-content">
                <div className="recovery-logo"><AppLogo /></div>
                <section className="recovery-card" aria-labelledby="recovery-title">
                    <h1 id="recovery-title">{forgot ? 'Forgot your password?' : title}</h1>
                    <p className="recovery-description">{forgot
                        ? "Enter your registered email address and we'll send you a password reset link."
                        : description}</p>
                    {children}
                </section>
            </div>
        </main>
    );
}
