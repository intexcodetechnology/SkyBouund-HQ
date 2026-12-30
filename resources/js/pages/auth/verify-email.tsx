import { Send } from 'lucide-react';
// Components
import { Form, Head } from '@inertiajs/react';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { logout } from '@/routes';
import { send } from '@/routes/verification';

export default function VerifyEmail({
    status,
    deliveryStatus,
}: {
    status?: string;
    deliveryStatus?: string | null;
}) {
    return (
        <>
            <Head title="Email verification" />

            {status === 'verification-delivery-failed' && (
                <p role="alert" className="text-destructive">
                    Verification email could not be sent. Check your email
                    service configuration or try resending.
                </p>
            )}
            {(status === 'verification-link-sent' ||
                deliveryStatus === 'pending') && (
                <div role="status" className="recovery-status">
                    {deliveryStatus === 'pending'
                        ? 'Your verification email is queued for delivery. It has not been sent yet.'
                        : 'A verification email has been requested. Check your inbox for the secure link.'}
                </div>
            )}

            <Form {...send.form()} className="space-y-6 text-center">
                {({ processing }) => (
                    <>
                        <Button
                            type="submit"
                            className="w-full"
                            disabled={processing}
                        >
                            {processing ? <Spinner /> : <Send aria-hidden="true" />}
                            Resend Verification Email
                        </Button>

                        <TextLink
                            href={logout()}
                            className="mx-auto block text-sm"
                        >
                            Logout
                        </TextLink>
                    </>
                )}
            </Form>
        </>
    );
}

VerifyEmail.layout = {
    title: 'Email verification',
    description:
        'Verify your email address using the secure verification link. You can request a new link below.',
};
