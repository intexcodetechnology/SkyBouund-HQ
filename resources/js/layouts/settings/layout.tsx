import { Link, usePage } from '@inertiajs/react';
import {
    UserRound,
    ShieldCheck,
    CreditCard,
    Palette,
    Menu,
    X,
} from 'lucide-react';
import type { PropsWithChildren } from 'react';
import ProfileAvatar from '@/components/profile-avatar';
import { useWorkspaceClock } from '@/hooks/use-workspace-clock';
import { Button } from '@/components/ui/button';
import { useAppNavigation } from '@/hooks/use-app-navigation';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { toUrl } from '@/lib/utils';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { Auth } from '@/types';
import '../../../css/settings.css';

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const navigation = useAppNavigation();
    const { auth } = usePage<{ auth: Auth & { platformAdmin?: boolean } }>()
        .props;
    const items = [
        { title: 'Profile', href: edit(), icon: UserRound },
        ...(!auth.platformAdmin
            ? [
                  {
                      title: 'Billing',
                      href: '/billing',
                      icon: CreditCard,
                  },
              ]
            : []),
        { title: 'Security', href: editSecurity(), icon: ShieldCheck },
        { title: 'Appearance', href: '/settings/appearance', icon: Palette },
    ];
    const active = items.find((item) => isCurrentOrParentUrl(item.href));
    const { dateTime } = useWorkspaceClock();
    const lastLoginText = auth.user.last_login_at
        ? dateTime(auth.user.last_login_at)
        : null;
    return (
        <div className="settings-shell">
            <aside
                className="settings-panel"
                aria-label="Account settings navigation"
            >
                <div className="settings-panel-heading">
                    {navigation?.mobile && (
                        <Button
                            id="mobile-navigation-toggle"
                            variant="ghost"
                            size="icon"
                            aria-label={
                                navigation.open
                                    ? 'Close navigation'
                                    : 'Open navigation'
                            }
                            aria-controls="workspace-sidebar"
                            aria-expanded={navigation.open}
                            onClick={navigation.toggle}
                        >
                            {navigation.open ? <X /> : <Menu />}
                        </Button>
                    )}
                    <h1>Settings</h1>
                </div>
                <div className="settings-panel-body">
                    <div
                        className="settings-user-card animated-card"
                    >
                        <ProfileAvatar user={auth.user} />
                        <div>
                            <strong>{auth.user.name}</strong>
                            <span>{auth.user.email}</span>
                        </div>
                    </div>
                    <p className="settings-section-label">Settings</p>
                    <nav aria-label="Settings">
                        {items.map((item) => (
                            <Link
                                key={toUrl(item.href)}
                                href={item.href}
                                aria-current={
                                    isCurrentOrParentUrl(item.href)
                                        ? 'page'
                                        : undefined
                                }
                            >
                                <item.icon size={18} aria-hidden="true" />
                                {item.title}
                            </Link>
                        ))}
                    </nav>
                </div>
                <footer className="settings-panel-footer">
                    <p>
                        Last login:{' '}
                        {lastLoginText ? (
                            <time
                                dateTime={auth.user.last_login_at ?? undefined}
                                title="Workspace local time"
                            >
                                {lastLoginText}
                            </time>
                        ) : (
                            'Not recorded yet'
                        )}
                    </p>
                    <p className="settings-system-watermark">
                        © {new Date().getFullYear()} SkyBound HQ. All rights
                        reserved.
                    </p>
                </footer>
            </aside>
            <section
                className="settings-content"
                aria-labelledby="settings-page-title"
            >
                <header className="settings-content-heading">
                    <h2 id="settings-page-title">
                        {active?.title ?? 'Profile'}
                    </h2>
                </header>
                <div className="settings-content-body">{children}</div>
            </section>
        </div>
    );
}
