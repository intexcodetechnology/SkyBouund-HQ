// Agent: Auto Dialing. The page itself is shared with Admins (shared/auto-dialing.tsx).
import type { ComponentProps } from 'react';
import AutoDialing from '../shared/auto-dialing';

/**
 * Agents see their calling progress, and open WhatsApp without the contact permission checkbox;
 * Do Not Call still blocks it.
 */
export default function AgentAutoDialing(
    props: ComponentProps<typeof AutoDialing>,
) {
    return <AutoDialing {...props} askPermission={false} showCallStats />;
}
