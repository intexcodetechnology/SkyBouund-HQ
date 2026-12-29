// Components
import { Form, Head } from '@inertiajs/react';
import {
    LoaderCircle,
    Send,
} from 'lucide-react';
import InputError from '@/components/input-error';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { email } from '@/routes/password';

export default function ForgotPassword({ status, loginUrl = '/login' }: { status?: string; loginUrl?: string }) {
    return (
        <>
            <Head title="Forgot password" />

            {status && (
                <div role="status" className="recovery-status">
                    {status}
                </div>
            )}

            <div className="space-y-6">
                <Form {...email.form()}>
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    required
                                    aria-invalid={!!errors.email}
                                    aria-describedby={errors.email ? 'email-error' : undefined}
                                    autoFocus
                                    placeholder="email@example.com"
                                />

                                <InputError id="email-error" message={errors.email} />
                            </div>

                            <div className="my-6 flex items-center justify-start">
                                <Button
                                    type="submit"
                                    className="w-full"
                                    disabled={processing}
                                    aria-busy={processing}
                                    data-test="email-password-reset-link-button"
                                >
                                    {processing ? (
                                        <LoaderCircle className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Send aria-hidden="true" />
                                    )}
                                    Send Reset Link
                                </Button>
                            </div>
                        </>
                    )}
                </Form>

                <div className="recovery-back">
                    <TextLink href={loginUrl}>Back to Login</TextLink>
                </div>
            </div>
        </>
    );
}

ForgotPassword.layout = {
    title: 'Forgot password',
    description: 'Enter your email to receive a password reset link',
};
