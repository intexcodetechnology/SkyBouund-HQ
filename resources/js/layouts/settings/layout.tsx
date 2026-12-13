import { Link, usePage } from '@inertiajs/react';
import { UserRound, ShieldCheck, CreditCard, Palette } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import ProfileAvatar from '@/components/profile-avatar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { toUrl } from '@/lib/utils';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { Auth } from '@/types';
import '../../../css/settings.css';

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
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
    return (
        <div className="settings-shell">
            <aside
                className="settings-panel"
                aria-label="Account settings navigation"
            >
                <h1>Settings</h1>
                <div className="settings-user-card animated-card">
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
            </aside>
            <section className="settings-content">{children}</section>
        </div>
    );
}
