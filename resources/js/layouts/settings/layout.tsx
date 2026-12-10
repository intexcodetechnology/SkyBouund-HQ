import { Link, usePage } from '@inertiajs/react';
import { UserRound, ShieldCheck, Palette, CreditCard } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import ProfileAvatar from '@/components/profile-avatar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { toUrl } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { Auth } from '@/types';
import '../../../css/settings.css';

const items = [
    { title: 'Billing', href: '/billing', icon: CreditCard },
    { title: 'Profile', href: edit(), icon: UserRound },
    { title: 'Security', href: editSecurity(), icon: ShieldCheck },
    { title: 'Appearance', href: editAppearance(), icon: Palette },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const { auth } = usePage<{ auth: Auth }>().props;
    return (
        <div className="settings-shell">
            <aside
                className="settings-panel"
                aria-label="Account settings navigation"
            >
                <h1>Settings</h1>
                <div className="settings-user-card">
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
