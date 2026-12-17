import { useState } from 'react';
import type { User } from '@/types';

/** The user's photo or chosen avatar, or their initials when there is none. */
export function AvatarContent({ user }: { user: User }) {
    const [failedSource, setFailedSource] = useState<string>();
    const initials =
        user.name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0])
            .join('')
            .toUpperCase() || '?';

    return user.avatar && user.avatar !== failedSource ? (
        <img
            src={user.avatar}
            alt=""
            onError={() => setFailedSource(user.avatar ?? undefined)}
        />
    ) : (
        initials
    );
}

export default function ProfileAvatar({
    user,
    className = '',
}: {
    user: User;
    className?: string;
}) {
    return (
        <span
            className={`settings-avatar ${className}`}
            aria-label={`${user.name} profile avatar`}
            role="img"
        >
            <AvatarContent user={user} />
        </span>
    );
}
