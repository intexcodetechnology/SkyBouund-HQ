import type { ComponentProps } from 'react';

/** Native new-tab links keep in-progress checkout and registration state intact. */
export default function LegalLink({
    policy,
    draft = false,
    children,
    ...props
}: Omit<ComponentProps<'a'>, 'href' | 'target' | 'rel'> & {
    policy: 'terms' | 'privacy';
    draft?: boolean;
}) {
    return (
        <a
            {...props}
            href={`/${policy}${draft ? '?preview=draft' : ''}`}
            target="_blank"
            rel="noopener noreferrer"
        >
            {children ??
                (policy === 'terms' ? 'Terms & Conditions' : 'Privacy Policy')}
        </a>
    );
}
