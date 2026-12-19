import type { Field } from "@/components/billing-ui";
export const configurationFields: Field[] = [
    {
        name: "extra_agent_monthly_amount",
        label: "Extra agent monthly price (MYR cents)",
        type: "number",
        min: 1,
    },
    { name: "issuer_name", label: "Legal issuer name" },
    { name: "issuer_address", label: "Issuer address", type: "textarea" },
    { name: "issuer_registration", label: "Issuer registration number" },
    {
        name: "issuer_tax_id",
        label: "Issuer tax identifier (if applicable)",
    },
    {
        name: "invoice_prefix",
        label: "Invoice prefix (letters, digits and hyphens)",
    },
    {
        name: "payment_instructions",
        label: "Approved manual payment instructions",
        type: "textarea",
    },
    {
        name: "tax_mode",
        label: "Tax policy",
        type: "select",
        options: [
            { value: "", label: "Not configured" },
            { value: "none", label: "Do not charge tax" },
            { value: "configured", label: "Apply configured tax" },
        ],
    },
    {
        name: "tax_basis_points",
        label: "Tax basis points (100 = 1%; no default rate)",
        type: "number",
        min: 0,
        max: 10000,
    },
    { name: "tax_label", label: "Tax label" },
    { name: "policy_version", label: "Published policy version" },
    { name: "terms_title", label: "Terms document title (optional)" },
    { name: "privacy_title", label: "Privacy document title (optional)" },
    {
        name: "terms_effective_date",
        label: "Terms effective date",
        type: "date",
    },
    {
        name: "privacy_effective_date",
        label: "Privacy effective date",
        type: "date",
    },
    { name: "terms_updated_at", label: "Terms last updated", type: "date" },
    { name: "privacy_updated_at", label: "Privacy last updated", type: "date" },
    {
        name: "terms_content",
        label: "Terms content (plain text; use ## headings and - list items)",
        type: "textarea",
    },
    {
        name: "terms_url",
        label: "Published external Terms URL (optional HTTPS)",
    },
    {
        name: "privacy_content",
        label: "Privacy content (plain text; use ## headings and - list items)",
        type: "textarea",
    },
    {
        name: "privacy_url",
        label: "Published external Privacy URL (optional HTTPS)",
    },
    {
        name: "policies_approved",
        label: "I approve the supplied policies for publication",
        type: "checkbox",
    },
    {
        name: "phone_required",
        label: "Require phone number during registration",
        type: "checkbox",
    },
];
