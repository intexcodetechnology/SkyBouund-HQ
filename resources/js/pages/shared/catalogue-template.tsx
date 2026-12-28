import { Head } from '@inertiajs/react';
import {
    ProductQuickAdd,
    WhatsAppTemplateCard,
    type WhatsAppTemplate,
} from '@/components/task-tools';
import { can, useWorkspace } from '@/components/workspace';
export type TaskRecord = {
    id: string;
    title: string;
    description: string | null;
    status: string;
    due_on: string;
    version: number;
    assignee?: { name: string };
    lead: { customer: { display_name: string } | null };
};
export default function Tasks({
    agents,
    categories,
    whatsapp,
}: {
    agents: { id: number; name: string }[];
    categories: string[];
    whatsapp: WhatsAppTemplate;
}) {
    const { workspace } = useWorkspace();
    return (
        <>
            <Head title="Catalogue & Template" />
            <div
                className={
                    can('products.manage', workspace) ? 'hq-two-col' : 'grid'
                }
            >
                {can('products.manage', workspace) && (
                    <ProductQuickAdd categories={categories} />
                )}
                <WhatsAppTemplateCard template={whatsapp} members={agents} />
            </div>
        </>
    );
}
