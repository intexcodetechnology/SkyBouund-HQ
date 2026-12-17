import { Head, Link } from "@inertiajs/react";
import type { PropsWithChildren } from "react";
import { SkyBoundLogo } from "@/components/skybound-logo";
import { CreditCard, Layers } from "lucide-react";
import "../../css/subscription.css";

export default function SubscriptionShell({
    title,
    children,
    variant = "default",
    showTestNotice = true,
}: PropsWithChildren<{
    title: string;
    variant?: "default" | "success" | "details";
    showTestNotice?: boolean;
}>) {
    return (
        <main
            className={`subscription-screen${variant === "details" ? " checkout-details-screen" : ""}`}
        >
            <Head title={title}>
                <meta name="referrer" content="same-origin" />
            </Head>
            <section
                className={`subscription-card animated-card${variant === "success" ? " payment-success-card" : ""}`}
            >
                <Link href="/" className="subscription-logo">
                    <SkyBoundLogo />
                </Link>
                {variant !== "success" && (
                    <>
                        {showTestNotice && (
                            <p className="subscription-test-label">
                                {variant === "details" && (
                                    <CreditCard size={16} aria-hidden="true" />
                                )}
                                TEST PAYMENT GATEWAY — NO REAL MONEY WILL BE CHARGED
                            </p>
                        )}
                        <h1>
                            {variant === "details" && <Layers size={28} aria-hidden="true" />}
                            {title}
                        </h1>
                    </>
                )}
                {children}
            </section>
        </main>
    );
}
