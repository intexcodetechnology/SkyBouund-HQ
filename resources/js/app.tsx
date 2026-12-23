import { createInertiaApp } from "@inertiajs/react";
import { Toaster } from "@/components/ui/sonner";
import { SystemPopup } from "@/components/system-popup";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initializeTheme } from "@/hooks/use-appearance";
import AppLayout from "@/layouts/app-layout";
import AuthLayout from "@/layouts/auth-layout";
import SettingsLayout from "@/layouts/settings/layout";
import AppearanceLayout from "@/layouts/appearance-layout";
import RecoveryLayout from "@/layouts/auth/recovery-layout";

const appName = import.meta.env.VITE_APP_NAME || "Laravel";

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name.startsWith("billing/"):
                return [AppearanceLayout, AppLayout, SettingsLayout];
            case name.startsWith("public/"):
            case name === "welcome":
            case name === "auth/login":
            case name === "auth/temporary-password":
            case name === "auth/agent-setup":
                return AppearanceLayout;
            case name.startsWith("auth/"):
                if (
                    ["auth/forgot-password", "auth/reset-password", "auth/verify-email"].includes(
                        name,
                    )
                ) {
                    return [AppearanceLayout, RecoveryLayout];
                }
                return [AppearanceLayout, AuthLayout];
            case name.startsWith("platform/"):
                return [AppearanceLayout, AppLayout];
            case name.startsWith("settings/"):
                return [AppearanceLayout, AppLayout, SettingsLayout];
            default:
                return [AppearanceLayout, AppLayout];
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
                <SystemPopup />
            </TooltipProvider>
        );
    },
    progress: {
        color: "var(--brand-text)",
    },
});

// This will set light / dark mode on load...
initializeTheme();
