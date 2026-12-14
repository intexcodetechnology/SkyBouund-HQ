import { Head, Link, router } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { useEffect } from 'react';
import AppLogo from '@/components/app-logo';
import LegalLink from '@/components/legal-link';
import '../../../css/legal.css';

type Policy = 'terms' | 'privacy';
type Props = {
    title: string;
    content: string;
    version: string;
    policy: Policy;
    draft?: boolean;
    lastUpdated?: string | null;
    effectiveDate?: string | null;
};
function displayDate(value?: string | null) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Not specified';
    const date = new Date(`${value}T00:00:00+08:00`);
    return Number.isNaN(date.getTime())
        ? 'Not specified'
        : new Intl.DateTimeFormat('en-MY', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'Asia/Kuala_Lumpur',
          }).format(date);
}
function LegalNavigation({
    policy,
    draft,
}: {
    policy: Policy;
    draft: boolean;
}) {
    return (
        <nav aria-label="Legal policies">
            <p className="legal-nav-label">Legal</p>
            <LegalLink
                policy="terms"
                draft={draft}
                aria-current={policy === 'terms' ? 'page' : undefined}
            />
            <LegalLink
                policy="privacy"
                draft={draft}
                aria-current={policy === 'privacy' ? 'page' : undefined}
            />
        </nav>
    );
}
function PolicyParagraphs({ text }: { text: string }) {
    return text
        .split(/\n\s*\n/)
        .filter((block) => block.trim())
        .map((block, index) => {
            const lines = block.trim().split('\n');
            if (lines.every((line) => /^[-*]\s+/.test(line)))
                return (
                    <ul key={index}>
                        {lines.map((line, item) => (
                            <li key={item}>{line.replace(/^[-*]\s+/, '')}</li>
                        ))}
                    </ul>
                );
            return <p key={index}>{block}</p>;
        });
}
export default function Legal({
    title,
    content,
    version,
    policy,
    draft = false,
    lastUpdated,
    effectiveDate,
}: Props) {
    useEffect(() => {
        let frame = 0;
        const revealHash = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                // Run after Inertia's scheduled restoration on reload/history visits.
                frame = requestAnimationFrame(() => {
                    const id = window.location.hash.slice(1);
                    if (id.startsWith('section-'))
                        document.getElementById(id)?.scrollIntoView();
                });
            });
        };
        const stopNavigate = router.on('navigate', revealHash);
        revealHash();
        window.addEventListener('load', revealHash);
        window.addEventListener('pageshow', revealHash);
        window.addEventListener('hashchange', revealHash);
        window.addEventListener('popstate', revealHash);
        return () => {
            cancelAnimationFrame(frame);
            stopNavigate();
            window.removeEventListener('load', revealHash);
            window.removeEventListener('pageshow', revealHash);
            window.removeEventListener('hashchange', revealHash);
            window.removeEventListener('popstate', revealHash);
        };
    }, []);
    // Treat configured content as text; only headings and simple lists are formatted.
    const parts = content.split(/^##[ \t]+/m);
    const introduction = parts.shift()?.trim() ?? '';
    const sections = parts.map((part, index) => {
        const newline = part.indexOf('\n');
        const heading = (newline < 0 ? part : part.slice(0, newline)).trim();
        const slug = heading
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        return {
            id: `section-${index + 1}-${slug}`,
            heading,
            text: newline < 0 ? '' : part.slice(newline + 1).trim(),
        };
    });
    return (
        <>
            <Head title={title}>
                {draft && <meta name="robots" content="noindex, nofollow" />}
            </Head>
            <header className="legal-topbar">
                <div className="public-container">
                    <Link
                        href="/"
                        className="legal-logo"
                        aria-label="SkyBound HQ home"
                    >
                        <AppLogo />
                    </Link>
                </div>
            </header>
            <main className="public-container legal-page">
                <aside className="legal-sidebar">
                    <div className="legal-desktop-nav">
                        <LegalNavigation policy={policy} draft={draft} />
                    </div>
                    <details className="legal-mobile-nav">
                        <summary>
                            Legal documents{' '}
                            <ChevronDown size={16} aria-hidden="true" />
                        </summary>
                        <LegalNavigation policy={policy} draft={draft} />
                    </details>
                </aside>
                <article className="legal-document" aria-label={title}>
                    <header className="legal-heading">
                        <h1>{title}</h1>
                        <p className="legal-updated">
                            Last updated: {displayDate(lastUpdated)}
                        </p>
                        <dl className="legal-metadata">
                            <div>
                                <dt>Version</dt>
                                <dd>{version}</dd>
                            </div>
                            <div>
                                <dt>Effective date</dt>
                                <dd>
                                    {draft
                                        ? 'Pending approval'
                                        : displayDate(effectiveDate)}
                                </dd>
                            </div>
                            <div>
                                <dt>Status</dt>
                                <dd>
                                    {draft
                                        ? 'Draft — not published'
                                        : 'Published'}
                                </dd>
                            </div>
                        </dl>
                    </header>
                    {draft && (
                        <aside className="legal-draft" role="note">
                            <strong>
                                Draft for review — not approved legal policy
                            </strong>
                            <p>
                                Business identity, contact details and
                                outstanding commercial and privacy terms require
                                confirmation. This preview does not change
                                checkout acceptance or publish new policies.
                            </p>
                        </aside>
                    )}
                    <div className="legal-introduction">
                        {introduction ? (
                            <PolicyParagraphs text={introduction} />
                        ) : (
                            <p>
                                {policy === 'terms'
                                    ? 'These terms describe the conditions for using SkyBound HQ accounts, subscriptions and workspace services.'
                                    : 'This notice describes personal information used in connection with SkyBound HQ accounts, subscriptions and workspaces.'}
                            </p>
                        )}
                    </div>
                    {sections.length > 0 && (
                        <nav
                            className="legal-contents"
                            aria-label="On this page"
                        >
                            <h2>On this page</h2>
                            <ol>
                                {sections.map((section) => (
                                    <li key={section.id}>
                                        <a href={`#${section.id}`}>
                                            {section.heading}
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </nav>
                    )}
                    {sections.map((section) => (
                        <section
                            id={section.id}
                            key={section.id}
                            className="legal-section"
                        >
                            <h2>{section.heading}</h2>
                            <PolicyParagraphs text={section.text} />
                        </section>
                    ))}
                </article>
            </main>
        </>
    );
}
