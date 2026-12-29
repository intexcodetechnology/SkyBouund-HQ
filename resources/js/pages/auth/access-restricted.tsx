import { LogOut } from 'lucide-react';
import { Head, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';

export default function AccessRestricted() {
    return (
        <>
            <Head title="Access restricted" />
            <h1 className="text-xl font-semibold">Account access restricted</h1>
            <p className="text-sm text-muted-foreground">
                Your account is suspended. Contact the platform administrator to
                review your access.
            </p>
            <Button onClick={() => router.post('/logout')}><LogOut aria-hidden="true" /> Logout</Button>
        </>
    );
}
