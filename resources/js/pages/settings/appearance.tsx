import { Head } from '@inertiajs/react';
import { Check, Palette } from 'lucide-react';
import AppearanceToggleTab from '@/components/appearance-tabs';
import { useAppearance } from '@/hooks/use-appearance';

export default function Appearance() {
    const { appearance } = useAppearance();
    return (
        <div className="settings-appearance">
            <Head title="Appearance" />
            <p className="settings-appearance-description">
                Choose Light or Dark for your workspace. Changes apply
                immediately and are saved automatically to your account.
            </p>
            <section
                className="settings-appearance-card"
                aria-label="Theme preference"
            >
                <div className="settings-appearance-heading">
                    <Palette size={22} aria-hidden="true" />
                    <div>
                        <h3>Workspace theme</h3>
                        <p>The sidebar switcher uses this same preference.</p>
                    </div>
                </div>
                <AppearanceToggleTab aria-label="Appearance preference" />
            </section>
            <section
                className="settings-appearance-preview"
                aria-label="Theme preview"
                data-preview-theme={appearance}
            >
                <h3>Theme preview</h3>
                <div
                    className="appearance-preview-card"
                >
                    <span className="appearance-preview-label">
                        SkyBound HQ
                    </span>
                    <h4>Your workspace, in your preferred theme.</h4>
                    <p>
                        Preview the background, text, cards and accent colors
                        used throughout your account.
                    </p>
                    <span
                        className="appearance-preview-action"
                        aria-hidden="true"
                    >
                        Primary action
                    </span>
                </div>
                <p className="appearance-preview-caption">
                    <Check size={16} aria-hidden="true" />
                    {appearance === 'light' ? 'Light' : 'Dark'} theme selected
                </p>
            </section>
            <p className="settings-appearance-description">
                Public pages always use Dark theme.
            </p>
        </div>
    );
}
