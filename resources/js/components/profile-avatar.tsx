import { useState } from 'react';
import type { User } from '@/types';
import '../../css/profile-photo.css';

export default function ProfileAvatar({
    user,
    className = '',
}: {
    user: User;
    className?: string;
}) {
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
    return (
        <span
            className={`settings-avatar profile-avatar ${className}`}
            aria-label={`${user.name} profile avatar`}
            role="img"
        >
            {user.avatar && user.avatar !== failedSource ? (
                <img
                    src={user.avatar}
                    alt=""
                    onError={() => setFailedSource(user.avatar ?? undefined)}
                />
            ) : (
                initials
            )}
        </span>
    );
}
