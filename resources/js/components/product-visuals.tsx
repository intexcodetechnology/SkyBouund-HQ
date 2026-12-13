import {
    AirVent,
    BedDouble,
    Droplets,
    Flame,
    Package,
    Sofa,
    Wind,
    type LucideIcon,
} from 'lucide-react';

type Tone = 'water' | 'air' | 'cool' | 'sleep' | 'heat' | 'home' | 'other';

/** Keyword rules, checked in order, that pick an icon and colour per category. */
const rules: { match: RegExp; icon: LucideIcon; tone: Tone }[] = [
    { match: /heater|kitchen|cook|stove/i, icon: Flame, tone: 'heat' },
    { match: /water|penapis air/i, icon: Droplets, tone: 'water' },
    { match: /air ?(purif|filter)|udara|purifier/i, icon: Wind, tone: 'air' },
    { match: /air ?con|aircond|cooler|cond/i, icon: AirVent, tone: 'cool' },
    {
        match: /mattress|tilam|bed|pillow|sleep/i,
        icon: BedDouble,
        tone: 'sleep',
    },
    { match: /sofa|furniture|massage|chair/i, icon: Sofa, tone: 'home' },
];

export function categoryVisual(category: string) {
    return (
        rules.find((rule) => rule.match.test(category)) ?? {
            icon: Package,
            tone: 'other' as Tone,
        }
    );
}

export function CategoryIcon({
    category,
    size = 'md',
}: {
    category: string;
    size?: 'sm' | 'md';
}) {
    const { icon: Icon, tone } = categoryVisual(category);
    return (
        <span
            className="hq-cat-icon"
            data-tone={tone}
            data-size={size}
            aria-hidden="true"
        >
            <Icon size={size === 'sm' ? 15 : 20} />
        </span>
    );
}

export function StatusBadge({ active }: { active: boolean }) {
    return (
        <span
            className={`hq-status hq-product-status ${active ? 'hq-status-active' : ''}`}
        >
            <span className="hq-status-dot" aria-hidden="true" />
            {active ? 'Active' : 'Inactive'}
        </span>
    );
}
