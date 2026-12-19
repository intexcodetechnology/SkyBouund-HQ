import { Link, router } from '@inertiajs/react';
import {
    ChevronsLeft,
    ChevronsRight,
    LogOut,
    UserRound,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import AppLogo from '@/components/app-logo';
import AppLogoIcon from '@/components/app-logo-icon';
import AppearanceToggleTab from '@/components/appearance-tabs';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';

type NavigationItem = { title: string; url: string; icon: LucideIcon; wrapLabel?: boolean };
type Props = {
    isPlatform: boolean;
    items: NavigationItem[];
    currentUrl?: string;
    accountSettings: boolean;
    collapsed: boolean;
    mobile: boolean;
    open: boolean;
    onToggle: () => void;
    onClose: () => void;
};

export default function AppSidebar({
    isPlatform,
    items,
    currentUrl,
    accountSettings,
    collapsed,
    mobile,
    open,
    onToggle,
    onClose,
}: Props) {
    const compact = collapsed && !mobile;
    const [activeTip, setActiveTip] = useState<string | null>(null);
    const [tipsReady, setTipsReady] = useState(false);
    const sidebar = useRef<HTMLElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        setActiveTip(null);
        setTipsReady(false);
        if (!compact) return;
        const timer = window.setTimeout(
            () => setTipsReady(true),
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 0
                : 250,
        );
        return () => clearTimeout(timer);
    }, [compact, currentUrl]);
    useEffect(() => {
        if (!mobile || !open) return;
        const previous = document.activeElement as HTMLElement | null;
        const frame = requestAnimationFrame(() => closeButton.current?.focus());
        const trap = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            const controls = Array.from(
                sidebar.current?.querySelectorAll<HTMLElement>(
                    'a[href],button,[tabindex]',
                ) ?? [],
            ).filter(
                (el) =>
                    el.tabIndex >= 0 &&
                    el.getClientRects().length > 0 &&
                    !el.hasAttribute('disabled'),
            );
            const first = controls[0],
                last = controls.at(-1);
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
            }
        };
        document.addEventListener('keydown', trap);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener('keydown', trap);
            previous?.focus();
        };
    }, [mobile, open]);
    const close = () => {
        setActiveTip(null);
        onClose();
    };
    const tip = (id: string, label: string, child: ReactElement) => (
        <Tooltip
            key={id}
            delayDuration={350}
            open={compact && tipsReady && activeTip === id}
            onOpenChange={(next) => {
                if (!compact || !tipsReady) return;
                setActiveTip((current) =>
                    next ? id : current === id ? null : current,
                );
            }}
        >
            <TooltipTrigger asChild>{child}</TooltipTrigger>
            {compact && tipsReady && activeTip === id && (
                <TooltipContent
                    side="right"
                    sideOffset={10}
                    className="hq-sidebar-tooltip"
                    onPointerDownOutside={() => setActiveTip(null)}
                >
                    {label}
                </TooltipContent>
            )}
        </Tooltip>
    );
    return (
        <TooltipProvider
            delayDuration={350}
            skipDelayDuration={0}
            disableHoverableContent
        >
            <aside
                ref={sidebar}
                id="workspace-sidebar"
                className="hq-sidebar"
                data-open={open}
                data-collapsed={compact}
                inert={mobile && !open}
                aria-hidden={mobile && !open ? true : undefined}
                role={mobile ? 'dialog' : undefined}
                aria-modal={mobile && open ? true : undefined}
                aria-label="Workspace navigation"
            >
                <div className="hq-sidebar-top">
                    <div className="hq-brand-header">
                        <Link
                            href={isPlatform ? '/platform' : '/dashboard'}
                            className="hq-brand"
                            aria-label={
                                isPlatform
                                    ? 'SkyBound HQ platform overview'
                                    : 'SkyBound HQ dashboard'
                            }
                            onClick={close}
                        >
                            <div className="hq-logo">
                                <AppLogoIcon className="size-10" />
                            </div>
                            <div>
                                <strong>
                                    <AppLogo />
                                </strong>
                                <small>
                                    {isPlatform
                                        ? 'Super Admin Portal'
                                        : 'Command Centre'}
                                </small>
                            </div>
                        </Link>
                        <Button
                            ref={closeButton}
                            type="button"
                            className="hq-collapse-toggle"
                            variant="ghost"
                            size="icon"
                            aria-label={
                                mobile
                                    ? 'Close sidebar'
                                    : collapsed
                                      ? 'Expand sidebar'
                                      : 'Collapse sidebar'
                            }
                            aria-expanded={mobile ? open : !collapsed}
                            aria-controls="workspace-sidebar"
                            onClick={() => {
                                setActiveTip(null);
                                mobile ? onClose() : onToggle();
                            }}
                        >
                            {mobile ? (
                                <X size={17} />
                            ) : collapsed ? (
                                <ChevronsRight size={17} />
                            ) : (
                                <ChevronsLeft size={17} />
                            )}
                        </Button>
                    </div>
                </div>
                <div className="hq-sidebar-scroll">
                    <nav className="hq-nav" aria-label="Main navigation">
                        {items.map((item) =>
                            tip(
                                item.url,
                                item.title,
                                <Link
                                    href={item.url}
                                    aria-label={item.title}
                                    data-wrap-label={item.wrapLabel || undefined}
                                    onClick={close}
                                    data-active={currentUrl === item.url}
                                    aria-current={
                                        currentUrl === item.url
                                            ? 'page'
                                            : undefined
                                    }
                                >
                                    <item.icon aria-hidden="true" />
                                    <span>{item.title}</span>
                                </Link>,
                            ),
                        )}
                    </nav>
                </div>
                <div className="hq-sidebar-footer">
                    <nav className="hq-nav hq-footer-nav" aria-label="Account">
                        {tip(
                            'my-profile',
                            'My Profile',
                            <Link
                                href="/settings/profile"
                                aria-label="My Profile"
                                data-active={accountSettings}
                                aria-current={accountSettings ? 'location' : undefined}
                                onClick={close}
                            >
                                <UserRound aria-hidden="true" />
                                <span>My Profile</span>
                            </Link>,
                        )}
                    </nav>
                    <AppearanceToggleTab
                        className="hq-sidebar-appearance"
                        aria-label="Sidebar appearance"
                    />
                    {tip(
                        'logout',
                        'Logout',
                        <button
                            type="button"
                            className="hq-logout"
                            aria-label="Logout"
                            onClick={() => {
                                setActiveTip(null);
                                router.post('/logout');
                            }}
                        >
                            <LogOut aria-hidden="true" />
                            <span>Logout</span>
                        </button>,
                    )}
                </div>
            </aside>
        </TooltipProvider>
    );
}
