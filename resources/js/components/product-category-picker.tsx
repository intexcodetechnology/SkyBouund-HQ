import { useState } from 'react';
import { Input } from '@/components/ui/input';

/** Standard catalog categories offered before an organisation adds its own. */
export const DEFAULT_PRODUCT_CATEGORIES = [
    'Water Filter',
    'Air Purifier',
    'Air Conditioner',
    'Mattress',
];

const NEW = '__new__';

export function categoryOptions(saved: string[]) {
    const seen = new Set<string>();
    return [...DEFAULT_PRODUCT_CATEGORIES, ...saved].filter((name) => {
        const key = name.trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * A dropdown of known categories with an "Add new category" escape hatch
 * that swaps in a text field.
 */
export function ProductCategoryPicker({
    id,
    value,
    onChange,
    categories,
    ...aria
}: {
    id: string;
    value: string;
    onChange: (value: string) => void;
    categories: string[];
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
}) {
    const options = categoryOptions(categories);
    const [adding, setAdding] = useState(
        () => value !== '' && !options.includes(value),
    );

    if (adding) {
        return (
            <div className="grid gap-1.5">
                <Input
                    id={id}
                    required
                    autoFocus
                    maxLength={100}
                    placeholder="e.g. Water Heater"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    {...aria}
                />
                <button
                    type="button"
                    className="hq-link-button"
                    onClick={() => {
                        setAdding(false);
                        onChange('');
                    }}
                >
                    Choose from the list instead
                </button>
            </div>
        );
    }

    return (
        <select
            id={id}
            required
            value={value}
            onChange={(e) => {
                if (e.target.value === NEW) {
                    setAdding(true);
                    onChange('');
                } else {
                    onChange(e.target.value);
                }
            }}
            {...aria}
        >
            <option value="">Select a category</option>
            {options.map((name) => (
                <option key={name} value={name}>
                    {name}
                </option>
            ))}
            <option value={NEW}>+ Add new category…</option>
        </select>
    );
}
