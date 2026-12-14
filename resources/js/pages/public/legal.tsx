import { BillingLayout, Panel } from '@/components/billing-ui';
export default function Legal({
    title,
    content,
    version,
}: {
    title: string;
    content: string;
    version: string;
}) {
    return (
        <BillingLayout title={title} showFooter={false}>
            <Panel animated={false}>
                <small>Published version: {version}</small>
                <div className="billing-pre">{content}</div>
            </Panel>
        </BillingLayout>
    );
}
