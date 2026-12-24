import "../../css/workspace-enhancements.css";
import { Link, usePage } from "@inertiajs/react";
import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import AppSidebar from "@/components/app-sidebar";
import LiveReminders from "@/components/live-reminders";
import { navigationForRole, navigationMatches } from "@/lib/app-navigation";
import { useSidebarCollapse } from "@/hooks/use-sidebar-collapse";
import { AppNavigationContext } from "@/hooks/use-app-navigation";
import { AvatarContent } from "@/components/profile-avatar";
import { Button } from "@/components/ui/button";
import { useWorkspace, can } from "@/components/workspace";
import type { BreadcrumbItem, User } from "@/types";
import "../../css/workspace.css";
import "../../css/sidebar.css";
import "../../css/console.css";
// Workspace pages reached from other screens rather than the sidebar.
const pageTitles: Record<string, string> = {
    "/products": "Product Catalog",
    "/dashboard": "Dashboard",
    "/auto-dialing": "Auto Dialling",
    "/catalogue-template": "Catalogue & Templates",
    "/tasks": "Task Management",
    "/customers": "Customer Database",
    "/agents": "Agent Management",
    "/reports": "Reports & Analytics",
    "/system-settings": "Workspace Settings",
};
export default function AppLayout({
    children,
}: {
    children: ReactNode;
    breadcrumbs?: BreadcrumbItem[];
}) {
    const page = usePage<{ auth: { user: User; platformAdmin?: boolean; portalRole?: string } }>();
    const { workspace, flash } = useWorkspace();
    const [open, setOpen] = useState(false);
    const { collapsed, mobile, toggle } = useSidebarCollapse(
        page.props.auth.user.id,
        page.props.auth.platformAdmin ? "super_admin" : (page.props.auth.portalRole ?? "subscriber"),
    );
    useEffect(() => {
        if (!mobile) setOpen(false);
    }, [mobile]);
    useEffect(() => {
        if (!mobile || !open) return;
        const close = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
                requestAnimationFrame(() =>
                    document.getElementById("mobile-navigation-toggle")?.focus(),
                );
            }
        };
        window.addEventListener("keydown", close);
        return () => window.removeEventListener("keydown", close);
    }, [mobile, open]);
    const isPlatform = Boolean(page.props.auth.platformAdmin);
    const navigation = navigationForRole(isPlatform ? "super_admin" : page.props.auth.portalRole);
    const path = page.url.split("?")[0];
    const accountSettings = /^\/(settings|billing)(\/|$)/.test(path);
    const current = navigation.find((item) => navigationMatches(item, path));
    const pageTitle = pageTitles[path] ?? Object.entries(pageTitles).find(
        ([url]) => path.startsWith(`${url}/`),
    )?.[1];
    const currentPageTitle = current?.title ?? pageTitle ?? (isPlatform ? "Owner Account Settings" : "Account Settings");
    const user = page.props.auth.user;
    const roleLabel = isPlatform
        ? "Super Admin"
        : page.props.auth.portalRole === "agent"
          ? "Agent"
          : page.props.auth.portalRole === "manager"
            ? "Manager"
            : "Admin";
    return (
        <div className="hq-shell">
            {open && mobile && (
                <button
                    className="hq-backdrop"
                    aria-label="Close navigation"
                    onClick={() => setOpen(false)}
                />
            )}
            <AppSidebar
                isPlatform={isPlatform}
                items={navigation.filter(
                    (n) =>
                        isPlatform ||
                        (!workspace ? n.url === "/dashboard" : can(n.permission, workspace)),
                )}
                currentUrl={current?.url}
                accountSettings={accountSettings}
                collapsed={collapsed}
                mobile={mobile}
                open={open}
                onToggle={toggle}
                onClose={() => setOpen(false)}
            />
            <div className="hq-main" inert={mobile && open}>
                {!accountSettings && (
                    <header className="hq-header">
                        <div className="hq-header-title">
                            <Button
                                id="mobile-navigation-toggle"
                                className="hq-mobile-toggle"
                                variant="ghost"
                                size="icon"
                                aria-label={open ? "Close navigation" : "Open navigation"}
                                aria-controls="workspace-sidebar"
                                aria-expanded={open}
                                onClick={() => setOpen(!open)}
                            >
                                {open ? <X /> : <Menu />}
                            </Button>
                            <h1 title={currentPageTitle}>{currentPageTitle}</h1>
                        </div>
                        {!isPlatform && workspace && page.props.auth.portalRole === "agent" && (
                            <LiveReminders userId={user.id} />
                        )}
                        {!accountSettings && (
                            <Link
                                href="/settings/profile"
                                className="hq-topbar-profile"
                                aria-label="Account settings"
                                title={user.name + " · Account Settings"}
                            >
                                <span className="hq-avatar" aria-hidden="true">
                                    <AvatarContent user={user} />
                                </span>
                                <span className="hq-topbar-profile-copy">
                                    <strong>{user.name}</strong>
                                    <small>{roleLabel}</small>
                                </span>
                            </Link>
                        )}
                    </header>
                )}
                <div className="hq-content" scroll-region="">
                    {flash?.notice && (
                        <div className="hq-notice" role="status">
                            {flash.notice}
                        </div>
                    )}
                    <AppNavigationContext.Provider
                        value={{
                            mobile,
                            open,
                            toggle: () => setOpen((current) => !current),
                        }}
                    >
                        {children}
                    </AppNavigationContext.Provider>
                </div>
            </div>
        </div>
    );
}
