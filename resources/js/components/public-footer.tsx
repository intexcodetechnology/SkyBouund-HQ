import { Link } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import LegalLink from '@/components/legal-link';
import CheckoutLink from '@/components/checkout-link';
import '../../css/public-footer.css';

const groups = [
    {
        title: 'Platform',
        links: [
            ['Home', '/'],
            ['Features', '/features'],
            ['Plans', '/plans'],
        ],
    },
    {
        title: 'Account',
        links: [
            ['Subscriber', '/login'],
            ['Super Admin', '/super-admin/login'],
            ['Get Started', '/checkout/start'],
        ],
    },
    {
        title: 'Legal & Support',
        links: [
            ['Terms & Conditions', '/terms'],
            ['Privacy Policy', '/privacy'],
        ],
    },
];

export default function PublicFooter() {
    return (
        <footer className="public-footer" aria-label="Public website footer">
            <div className="public-container">
                <div className="public-footer-grid">
                    <div className="public-footer-brand">
                        <Link
                            href="/"
                            aria-label="SkyBound HQ home"
                            className="public-footer-logo"
                        >
                            <AppLogo />
                            <span>COMMAND CENTRE</span>
                        </Link>
                        <p>
                            One command centre for your customers, teams, and
                            business operations.
                        </p>
                    </div>
                    {groups.map(({ title, links }) => (
                        <div className="public-footer-group" key={title}>
                            <h2>{title}</h2>
                            <nav aria-label={`Footer ${title}`}>
                                <ul>
                                    {links.map(([label, href]) => (
                                        <li key={label}>
                                            {href === '/terms' ||
                                            href === '/privacy' ? (
                                                <LegalLink
                                                    policy={
                                                        href === '/terms'
                                                            ? 'terms'
                                                            : 'privacy'
                                                    }
                                                >
                                                    {label}
                                                </LegalLink>
                                            ) : href === '/checkout/start' ? (
                                                <CheckoutLink>
                                                    {label}
                                                </CheckoutLink>
                                            ) : (
                                                <Link href={href}>{label}</Link>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        </div>
                    ))}
                </div>
                <div className="public-footer-bottom">
                    <p>
                        © {new Date().getFullYear()} SkyBound HQ. All rights
                        reserved.
                    </p>
                </div>
            </div>
        </footer>
    );
}
