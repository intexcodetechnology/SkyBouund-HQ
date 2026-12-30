import { Send } from 'lucide-react';
import { Form, Link } from '@inertiajs/react';
import EmailController from '@/actions/App/Http/Controllers/Settings/EmailController';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ChangeEmailForm({
    email,
    pendingEmail,
}: {
    email: string;
    pendingEmail?: string | null;
}) {
    return (
        <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
                Your current email is{' '}
                <strong className="break-all text-foreground">{email}</strong>.
                It keeps working until you open the confirmation link sent to
                the new address.
            </p>
            {pendingEmail && (
                <div className="profile-pending-email" role="status">
                    <p>
                        Waiting for confirmation:{' '}
                        <strong className="break-all">{pendingEmail}</strong>
                    </p>
                    <Link
                        href={EmailController.destroy()}
                        as="button"
                        preserveScroll
                        className="underline underline-offset-4"
                    >
                        Cancel change
                    </Link>
                </div>
            )}
            <Form
                {...EmailController.update.form()}
                options={{ preserveScroll: true }}
                resetOnError={['email_password']}
                resetOnSuccess
                className="space-y-6"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-2">
                            <Label htmlFor="new_email">New email address</Label>
                            <Input
                                id="new_email"
                                type="email"
                                name="email"
                                required
                                maxLength={255}
                                autoComplete="email"
                                placeholder="name@company.com"
                            />
                            <InputError message={errors.email} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="email_password">
                                Confirm with your password
                            </Label>
                            <PasswordInput
                                id="email_password"
                                name="email_password"
                                required
                                autoComplete="current-password"
                                placeholder="Current password"
                            />
                            <InputError message={errors.email_password} />
                        </div>
                        <div className="hq-form-footer">
                            <Button disabled={processing}>
                                <Send aria-hidden="true" />
                                Send Confirmation Link
                            </Button>
                        </div>
                    </>
                )}
            </Form>
        </div>
    );
}
