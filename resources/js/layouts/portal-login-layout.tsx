import type { ReactNode } from "react";
import AppLogo from "@/components/app-logo";
import "../../css/login.css";

/** Dedicated authentication card; public navigation and dashboards stay outside it. */
export default function PortalLoginLayout({
    admin = false,
    registration = false,
    children,
}: {
    admin?: boolean;
    registration?: boolean;
    children: ReactNode;
}) {
    return (
        <div className={`sky-portal${admin ? " sky-portal-admin" : ""}`}>
            <a href="#login-title" className="skip">
                Skip to {registration ? "registration" : "login"}
            </a>
            <div className="wrap">
                <main className="main">
                    <section className="intro" aria-label="Platform introduction">
                        <a className="login-brand" href="/" aria-label="SkyBound HQ home">
                            <AppLogo />
                        </a>
                        <div className="intro-copy">
                            <p className="eyebrow">WELCOME TO SKYBOUND HQ</p>
                            <h1>
                                Your business.
                                <br />
                                One command centre.
                            </h1>
                            <p>
                                Manage your customers, calling workflows, team tasks and business
                                performance — all in one place.
                            </p>
                        </div>
                    </section>
                    <section className="authshell" aria-labelledby="login-title">
                        {children}
                    </section>
                </main>
            </div>
        </div>
    );
}
