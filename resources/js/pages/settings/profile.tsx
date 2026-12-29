import {
    UserRound,
    Mail,
    BriefcaseBusiness,
    Building2,
    ChevronDown,
    MapPin,
    Pencil,
    Phone,
    Save,
    X,
} from 'lucide-react';
import AvatarPicker, { type AvatarPreset } from '@/components/avatar-picker';
import ChangeEmailForm from '@/components/change-email-form';
import ProfileAvatar from '@/components/profile-avatar';
import UpdatePasswordForm from '@/components/update-password-form';
import { Form, Head, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from '@inertiajs/react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { Auth } from '@/types';
import { send } from '@/routes/verification';

type PageProps = {
    auth: Auth & { portalRole?: string };
};

const statusMessages: Record<string, string> = {
    'email-changed': 'Your email address has been changed.',
    'email-link-invalid':
        'This confirmation link is no longer valid. Request a new one from Change email.',
    'email-taken':
        'That email address is now used by another account. Choose a different one.',
};

/** Personal Information, in order. The card and its edit form both use this list. */
const personalFields = [
    {
        name: 'name',
        label: 'Full Name',
        icon: UserRound,
        max: 255,
        autoComplete: 'name',
        placeholder: 'Full name',
    },
    { name: 'email', label: 'Email', icon: Mail },
    {
        name: 'job_title',
        label: 'Job Title',
        icon: BriefcaseBusiness,
        max: 100,
        autoComplete: 'organization-title',
        placeholder: 'e.g. Sales Manager',
    },
    {
        name: 'department',
        label: 'Department',
        icon: Building2,
        max: 100,
        autoComplete: 'off',
        placeholder: 'e.g. Sales',
    },
    {
        name: 'phone',
        label: 'Phone',
        icon: Phone,
        max: 30,
        autoComplete: 'tel',
        placeholder: 'e.g. +60 12-345 6789',
    },
    {
        name: 'location',
        label: 'Location',
        icon: MapPin,
        max: 150,
        autoComplete: 'off',
        placeholder: 'e.g. Kuala Lumpur',
    },
] as const;

export default function Profile({
    mustVerifyEmail,
    status,
    passwordRules,
    avatarPresets,
}: {
    mustVerifyEmail: boolean;
    status?: string;
    passwordRules: string;
    avatarPresets: AvatarPreset[];
}) {
    const { auth } = usePage<PageProps>().props;
    // Super Admins change their email and password under Security. That page needs a
    // verified email, so an unverified address can still be corrected here.
    const superAdmin = auth.portalRole === 'super_admin';
    const showEmail = !superAdmin || !auth.user.email_verified_at;

    const [editing, setEditing] = useState(false);
    const editButton = useRef<HTMLButtonElement>(null);
    // Closing drops unsaved input and returns keyboard focus to the Edit button.
    const closeEditor = () => {
        flushSync(() => setEditing(false));
        editButton.current?.focus({ preventScroll: true });
    };

    const value = (name: (typeof personalFields)[number]['name']) =>
        String(auth.user[name] ?? '').trim();
    return (
        <>
            <Head title="Profile settings" />

            <h1 className="sr-only">Profile settings</h1>

            {status && statusMessages[status] && (
                <p className="profile-status" role="status">
                    {statusMessages[status]}
                </p>
            )}
            <div className="profile-overview">
                <div className="profile-avatar-area">
                    <ProfileAvatar
                        user={auth.user}
                        className="settings-avatar-large"
                    />
                    <AvatarPicker presets={avatarPresets} />
                </div>
                <div className="profile-information-heading">
                    <h3>Personal Information</h3>
                    {!editing && (
                        <Button
                            ref={editButton}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(true)}
                        >
                            <Pencil aria-hidden="true" /> Edit Profile
                        </Button>
                    )}
                </div>
                {editing ? (
                    <Form
                        {...ProfileController.update.form()}
                        options={{
                            preserveScroll: true,
                        }}
                        onSuccess={closeEditor}
                        className="profile-information-card profile-edit-card"
                    >
                        {({ processing, errors }) => (
                            <>
                                {personalFields.map((field) => (
                                    <div key={field.name}>
                                        <field.icon
                                            size={20}
                                            aria-hidden="true"
                                        />
                                        {field.name === 'email' ? (
                                            <div>
                                                <span className="profile-edit-label">
                                                    {field.label}
                                                </span>
                                                <p>{value('email')}</p>
                                                <small>
                                                    {showEmail ? (
                                                        'To change it, use Change email below.'
                                                    ) : (
                                                        <>
                                                            To change it, go to{' '}
                                                            <Link
                                                                href={editSecurity()}
                                                                className="underline underline-offset-4"
                                                            >
                                                                Security
                                                            </Link>
                                                            .
                                                        </>
                                                    )}
                                                </small>
                                            </div>
                                        ) : (
                                            <div>
                                                <Label
                                                    htmlFor={field.name}
                                                    className="profile-edit-label"
                                                >
                                                    {field.label}
                                                </Label>
                                                <Input
                                                    id={field.name}
                                                    name={field.name}
                                                    type={
                                                        field.name === 'phone'
                                                            ? 'tel'
                                                            : 'text'
                                                    }
                                                    defaultValue={value(
                                                        field.name,
                                                    )}
                                                    required={
                                                        field.name === 'name'
                                                    }
                                                    autoFocus={
                                                        field.name === 'name'
                                                    }
                                                    maxLength={field.max}
                                                    autoComplete={
                                                        field.autoComplete
                                                    }
                                                    placeholder={
                                                        field.placeholder
                                                    }
                                                />
                                                <InputError
                                                    className="mt-2"
                                                    message={errors[field.name]}
                                                />
                                            </div>
                                        )}
                                    </div>
                                ))}

                                <div className="hq-form-footer profile-edit-actions">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={processing}
                                        onClick={closeEditor}
                                    >
                                        <X aria-hidden="true" />
                                        Cancel
                                    </Button>
                                    <Button
                                        disabled={processing}
                                        data-test="update-profile-button"
                                    >
                                        <Save aria-hidden="true" />
                                        Save Changes
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                ) : (
                    <dl className="profile-information-card animated-card">
                        {personalFields.map((field) => (
                            <div key={field.name}>
                                <field.icon size={20} aria-hidden="true" />
                                <div>
                                    <dt>{field.label}</dt>
                                    <dd>{value(field.name) || '—'}</dd>
                                </div>
                            </div>
                        ))}
                    </dl>
                )}
            </div>
            {showEmail && (
                <details
                    className="settings-edit-card"
                    open={Boolean(auth.user.pending_email) || undefined}
                >
                    <summary>
                        Change email{' '}
                        <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <div className="space-y-6">
                        {mustVerifyEmail &&
                            auth.user.email_verified_at === null && (
                                <div>
                                    <p className="text-sm text-muted-foreground">
                                        Your email address is unverified.{' '}
                                        <Link
                                            href={send()}
                                            as="button"
                                            className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                        >
                                            Click here to re-send the
                                            verification email.
                                        </Link>
                                    </p>

                                    {status === 'verification-link-sent' && (
                                        <div className="mt-2 text-sm font-medium text-green-600">
                                            A new verification link has been
                                            sent to your email address.
                                        </div>
                                    )}
                                </div>
                            )}
                        <ChangeEmailForm
                            email={auth.user.email}
                            pendingEmail={auth.user.pending_email}
                        />
                    </div>
                </details>
            )}
            {!superAdmin && (
                <details className="settings-edit-card">
                    <summary>
                        Change password{' '}
                        <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <UpdatePasswordForm passwordRules={passwordRules} />
                </details>
            )}
            <div className="settings-danger-card">
                <DeleteUser />
            </div>
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
