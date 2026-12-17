import {
    UserRound,
    Mail,
    BriefcaseBusiness,
    Building2,
    ChevronDown,
    MapPin,
    Phone,
} from 'lucide-react';
import AvatarPicker, { type AvatarPreset } from '@/components/avatar-picker';
import ChangeEmailForm from '@/components/change-email-form';
import ProfileAvatar from '@/components/profile-avatar';
import UpdatePasswordForm from '@/components/update-password-form';
import { Form, Head, usePage } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import type { Auth } from '@/types';
import { send } from '@/routes/verification';

type PageProps = {
    auth: Auth;
};

const statusMessages: Record<string, string> = {
    'email-changed': 'Your email address has been changed.',
    'email-link-invalid':
        'This confirmation link is no longer valid. Request a new one below.',
    'email-taken':
        'That email address is now used by another account. Choose a different one.',
};

const detailFields = [
    {
        name: 'job_title',
        label: 'Job Title',
        max: 100,
        autoComplete: 'organization-title',
        placeholder: 'e.g. Sales Manager',
    },
    {
        name: 'department',
        label: 'Department',
        max: 100,
        autoComplete: 'off',
        placeholder: 'e.g. Sales',
    },
    {
        name: 'phone',
        label: 'Phone',
        max: 30,
        autoComplete: 'tel',
        placeholder: 'e.g. +60 12-345 6789',
    },
    {
        name: 'location',
        label: 'Location',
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

    const optional = (value: unknown) =>
        typeof value === 'string' && value.trim() ? value : '—';
    const information = [
        { label: 'Full Name', value: auth.user.name, icon: UserRound },
        { label: 'Email', value: auth.user.email, icon: Mail },
        {
            label: 'Job Title',
            value: optional(auth.user.job_title),
            icon: BriefcaseBusiness,
        },
        {
            label: 'Department',
            value: optional(auth.user.department),
            icon: Building2,
        },
        { label: 'Phone', value: optional(auth.user.phone), icon: Phone },
        {
            label: 'Location',
            value: optional(auth.user.location),
            icon: MapPin,
        },
    ];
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
                <h3>Personal Information</h3>
                <dl className="profile-information-card animated-card">
                    {information.map((field) => (
                        <div key={field.label}>
                            <field.icon size={20} aria-hidden="true" />
                            <div>
                                <dt>{field.label}</dt>
                                <dd>{field.value}</dd>
                            </div>
                        </div>
                    ))}
                </dl>
            </div>
            <details className="settings-edit-card">
                <summary>
                    Edit profile <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <div className="space-y-6">
                    <Heading
                        variant="small"
                        title="Edit personal information"
                        description="Update your name, job and contact details"
                    />

                    <Form
                        {...ProfileController.update.form()}
                        options={{
                            preserveScroll: true,
                        }}
                        className="space-y-6"
                    >
                        {({ processing, errors }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="name">Name</Label>

                                    <Input
                                        id="name"
                                        className="mt-1 block w-full"
                                        defaultValue={auth.user.name}
                                        name="name"
                                        required
                                        autoComplete="name"
                                        placeholder="Full name"
                                    />

                                    <InputError
                                        className="mt-2"
                                        message={errors.name}
                                    />
                                </div>

                                <div className="grid gap-6 sm:grid-cols-2">
                                    {detailFields.map((field) => (
                                        <div
                                            key={field.name}
                                            className="grid content-start gap-2"
                                        >
                                            <Label htmlFor={field.name}>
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
                                                defaultValue={String(
                                                    auth.user[field.name] ?? '',
                                                )}
                                                maxLength={field.max}
                                                autoComplete={
                                                    field.autoComplete
                                                }
                                                placeholder={field.placeholder}
                                            />
                                            <InputError
                                                message={errors[field.name]}
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="flex items-center gap-4">
                                    <Button
                                        disabled={processing}
                                        data-test="update-profile-button"
                                    >
                                        Save
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </div>
            </details>
            <details
                className="settings-edit-card"
                open={Boolean(auth.user.pending_email) || undefined}
            >
                <summary>
                    Change email <ChevronDown size={18} aria-hidden="true" />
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
                                        Click here to re-send the verification
                                        email.
                                    </Link>
                                </p>

                                {status === 'verification-link-sent' && (
                                    <div className="mt-2 text-sm font-medium text-green-600">
                                        A new verification link has been sent to
                                        your email address.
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
            <details className="settings-edit-card">
                <summary>
                    Change password <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <UpdatePasswordForm passwordRules={passwordRules} />
            </details>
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
