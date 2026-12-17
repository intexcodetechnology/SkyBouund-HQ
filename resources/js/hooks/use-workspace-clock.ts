import { usePage } from '@inertiajs/react';
export type Regional = {
    timezone?: string;
    date_format?: string;
    time_format?: string;
};
export function workspaceDate(
    value: string | null | undefined,
    regional: Regional = {},
    includeTime = false,
): string {
    if (!value) return '—';
    const calendar = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const normalized = calendar
        ? `${value}T00:00:00Z`
        : /^\d{4}-\d{2}-\d{2} \d{2}:/.test(value)
          ? value.replace(' ', 'T') + 'Z'
          : value;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return '—';
    const timezone = regional.timezone ?? 'Asia/Kuala_Lumpur';
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: calendar ? 'UTC' : timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(parsed);
    const part = (type: string) =>
        parts.find((p) => p.type === type)?.value ?? '';
    const date =
        regional.date_format === 'YYYY-MM-DD'
            ? `${part('year')}-${part('month')}-${part('day')}`
            : regional.date_format === 'MM/DD/YYYY'
              ? `${part('month')}/${part('day')}/${part('year')}`
              : `${part('day')}/${part('month')}/${part('year')}`;
    return includeTime && !calendar
        ? `${date}, ${new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: regional.time_format === '12' }).format(parsed)}`
        : date;
}
export function useWorkspaceClock() {
    const { workspace } = usePage<{ workspace?: { regional?: Regional } }>()
        .props;
    return {
        date: (value?: string | null) =>
            workspaceDate(value, workspace?.regional),
        dateTime: (value?: string | null) =>
            workspaceDate(value, workspace?.regional, true),
    };
}

export function malaysianLastLogin(value: string | null | undefined): string {
    return workspaceDate(
        value,
        {
            timezone: 'Asia/Kuala_Lumpur',
            date_format: 'DD/MM/YYYY',
            time_format: '12',
        },
        true,
    ).replace(/\b(am|pm)\b/gi, (period) => period.toUpperCase());
}
