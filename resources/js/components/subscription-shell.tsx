import { Head, Link } from '@inertiajs/react';
import type { PropsWithChildren } from 'react';
import { SkyBoundLogo } from '@/components/skybound-logo';
import '../../css/subscription.css';

export default function SubscriptionShell({
    title,
    children,
    variant = 'default',
    showTestNotice = true,
}: PropsWithChildren<{
    title: string;
    variant?: 'default' | 'success';
    showTestNotice?: boolean;
}>) {
    return (
        <main className="subscription-screen">
            <Head title={title}>
                <meta name="referrer" content="same-origin" />
            </Head>
            <section
                className={`subscription-card animated-card${variant === 'success' ? ' payment-success-card' : ''}`}
            >
                <Link href="/" className="subscription-logo">
                    <SkyBoundLogo />
                </Link>
                {variant !== 'success' && (
                    <>
                        {showTestNotice && (
                            <p className="subscription-test-label">
                                TEST PAYMENT GATEWAY — NO REAL MONEY WILL BE
                                CHARGED
                            </p>
                        )}
                        <h1>{title}</h1>
                    </>
                )}
                {children}
            </section>
        </main>
    );
}
