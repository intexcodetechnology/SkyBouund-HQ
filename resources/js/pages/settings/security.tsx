import { Head, usePage } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import ChangeEmailForm from '@/components/change-email-form';
import Heading from '@/components/heading';
import UpdatePasswordForm from '@/components/update-password-form';
import { edit } from '@/routes/security';
import type { Auth } from '@/types';
import type { Props as ManagePasskeysProps } from '@/components/manage-passkeys';
import ManagePasskeys from '@/components/manage-passkeys';

// oxfmt-ignore
type Props = {
    passwordRules: string;
} & ManagePasskeysProps;

export default function Security(props: Props) {
    const { auth } = usePage<{ auth: Auth & { portalRole?: string } }>().props;
    return (
        <>
            <Head title="Security settings" />

            <h1 className="sr-only">Security settings</h1>

            {auth.portalRole === 'super_admin' ? (
                <>
                    <details
                        className="settings-edit-card"
                        open={Boolean(auth.user.pending_email) || undefined}
                    >
                        <summary>
                            Change email{' '}
                            <ChevronDown size={18} aria-hidden="true" />
                        </summary>
                        <ChangeEmailForm
                            email={auth.user.email}
                            pendingEmail={auth.user.pending_email}
                        />
                    </details>
                    <details className="settings-edit-card">
                        <summary>
                            Change password{' '}
                            <ChevronDown size={18} aria-hidden="true" />
                        </summary>
                        <UpdatePasswordForm
                            passwordRules={props.passwordRules}
                        />
                    </details>
                </>
            ) : (
                <div className="space-y-6">
                    <Heading
                        variant="small"
                        title="Update password"
                        description="Ensure your account is using a long, random password to stay secure"
                    />

                    <UpdatePasswordForm passwordRules={props.passwordRules} />
                </div>
            )}

            <ManagePasskeys
                canManagePasskeys={props.canManagePasskeys}
                passkeys={props.passkeys}
            />
        </>
    );
}

Security.layout = {
    breadcrumbs: [
        {
            title: 'Security settings',
            href: edit(),
        },
    ],
};
