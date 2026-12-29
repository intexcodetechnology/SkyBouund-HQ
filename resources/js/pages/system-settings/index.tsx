import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import {
    ArrowLeft,
    ArrowRight,
    Building2,
    GitBranch,
    Package,
    Phone,
    MessageCircle,
    Bell,
    Globe,
    Workflow,
    Save,
    Plus,
    Pencil,
    ShieldCheck,
    X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import '../../../css/workspace-settings.css';

type Value = string | number | boolean | string[] | File | null;
type Data = Record<string, Value>;
type Branch = {
    id: string;
    name: string;
    address: string;
    contact: string;
    active: boolean;
};
type Product = {
    id: string;
    name: string;
    model_code: string;
    monthly_price: string;
    contract_months: number | null;
    description: string;
    is_active: boolean;
    version: number;
    category: { name: string };
};
type Template = { id: string; title: string; category: string; body: string };
type Props = {
    section: string | null;
    preferences: Record<string, Data>;
    revision: number;
    branches: Branch[];
    activeBranch: string;
    switchableBranches: string[];
    branchLimit: number;
    products: Product[];
    templates: Template[];
    timezones: string[];
    outcomes: Record<string, string>;
};
const sections: {
    key: string;
    title: string;
    description: string;
    Icon: LucideIcon;
    status: string;
}[] = [
    {
        key: 'organization',
        title: 'Organization Settings',
        description:
            'Business identity, contact details and your company logo.',
        Icon: Building2,
        status: 'Workspace profile',
    },
    {
        key: 'branches',
        title: 'Branch Management',
        description:
            'Manage branch details, availability and subscription capacity.',
        Icon: GitBranch,
        status: 'Subscription limits apply',
    },
    {
        key: 'products',
        title: 'Product Management',
        description:
            'Maintain the catalog used by customers and calling teams.',
        Icon: Package,
        status: 'Connected to Customer Database',
    },
    {
        key: 'calling',
        title: 'Calling Settings',
        description:
            'Set manual calling preferences, retry limits and permitted hours.',
        Icon: Phone,
        status: 'Asterisk · Pending integration',
    },
    {
        key: 'whatsapp',
        title: 'WhatsApp Templates',
        description:
            'Prepare branch message templates for customer conversations.',
        Icon: MessageCircle,
        status: 'Manual handoff only',
    },
    {
        key: 'notifications',
        title: 'Notification Settings',
        description: 'Choose reminder preferences for your workspace.',
        Icon: Bell,
        status: 'Delivery channels · KIV',
    },
    {
        key: 'regional',
        title: 'Regional Settings',
        description:
            'Set your timezone, date display and business working hours.',
        Icon: Globe,
        status: 'UTC storage · Local display',
    },
    {
        key: 'automation',
        title: 'Automation Settings',
        description:
            'Review upcoming follow-up, expiry and callback automation.',
        Icon: Workflow,
        status: 'KIV · Worker integration',
    },
];
const categories = {
    introduction: 'Customer introduction',
    promotion: 'Product promotion',
    follow_up: 'Follow-up',
    appointment: 'Appointment reminder',
    expiry: 'Contract expiry reminder',
    callback: 'Customer callback',
};
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export default function WorkspaceSettings(props: Props) {
    return (
        <SettingsView key={`${props.section}-${props.revision}`} {...props} />
    );
}
function SettingsView({
    section,
    preferences,
    revision,
    branches,
    activeBranch,
    switchableBranches,
    branchLimit,
    products,
    templates,
    timezones,
    outcomes,
}: Props) {
    const meta = sections.find((s) => s.key === section);
    const initial: Data =
        section === 'branches'
            ? { id: '', name: '', address: '', contact: '', active: true }
            : section === 'whatsapp'
              ? { id: '', title: '', category: 'introduction', body: '' }
              : section === 'products'
                ? {
                      name: '',
                      model_code: '',
                      category: '',
                      monthly_price: '0',
                      contract_months: '',
                      description: '',
                      is_active: true,
                      version: 1,
                  }
                : (preferences[section ?? ''] ?? {});
    const form = useForm<Data>({ ...initial, revision });
    const [productId, setProductId] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    function field(
        name: string,
        label: string,
        type = 'text',
        options?: { value: string; label: string }[],
        required = false,
    ) {
        return (
            <label className="workspace-settings-field" key={name}>
                <span>
                    {label}
                    {required && <span className="workspace-required"> *</span>}
                </span>
                {type === 'textarea' ? (
                    <textarea
                        value={String(form.data[name] ?? '')}
                        maxLength={name === 'body' ? 1000 : 4000}
                        onChange={(e) => form.setData(name, e.target.value)}
                        required={required}
                    />
                ) : type === 'select' ? (
                    <select
                        value={String(form.data[name] ?? '')}
                        onChange={(e) => form.setData(name, e.target.value)}
                        required={required}
                    >
                        {options?.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                ) : (
                    <input
                        type={type}
                        step={name === 'monthly_price' ? '0.01' : undefined}
                        value={String(form.data[name] ?? '')}
                        min={
                            type === 'number'
                                ? name === 'monthly_price'
                                    ? 0
                                    : 1
                                : undefined
                        }
                        max={name === 'contract_months' ? 600 : undefined}
                        onChange={(e) => form.setData(name, e.target.value)}
                        required={required}
                    />
                )}{' '}
                {form.errors[name] && (
                    <small role="alert">{form.errors[name]}</small>
                )}
            </label>
        );
    }
    function toggle(name: string, label: string, disabled = false) {
        return (
            <div className="workspace-settings-toggle" key={name}>
                <span>{label}</span>
                <button
                    type="button"
                    role="switch"
                    aria-label={label}
                    aria-checked={!!form.data[name]}
                    disabled={disabled}
                    onClick={() => form.setData(name, !form.data[name])}
                >
                    <span />
                </button>
            </div>
        );
    }
    function edit(data: Data) {
        form.setData({ ...data, revision });
        form.clearErrors();
        setEditing(true);
    }
    const save = (event: React.FormEvent) => {
        event.preventDefault();
        if (section === 'products') {
            if (productId)
                form.patch(`/products/${productId}`, {
                    preserveScroll: true,
                    onSuccess: () => setEditing(false),
                });
            else
                form.post('/products', {
                    preserveScroll: true,
                    onSuccess: () => setEditing(false),
                });
        } else
            form.post(`/system-settings/${section}`, { preserveScroll: true });
    };
    return (
        <div className="workspace-settings">
            <Head title="Workspace Settings" />
            {!section ? (
                <>
                    <p className="workspace-settings-intro">
                        Configure your business, branches and team workflows.
                        Personal preferences remain in Account Settings.
                    </p>
                    <div className="workspace-settings-grid">
                        {sections.map(
                            ({ key, title, description, Icon, status }) => (
                                <Link
                                    className="workspace-settings-card animated-card"
                                    href={`/system-settings/${key}`}
                                    key={key}
                                >
                                    <span
                                        className="workspace-settings-corners"
                                        aria-hidden="true"
                                    />
                                    <span className="workspace-settings-icon">
                                        <Icon size={24} />
                                    </span>
                                    <h2>{title}</h2>
                                    <p>{description}</p>
                                    <span className="workspace-settings-status">
                                        {key === 'branches'
                                            ? `${branches.length} / ${branchLimit} branches`
                                            : status}
                                    </span>
                                    <span className="workspace-settings-card-action">
                                        Manage Settings <ArrowRight size={18} />
                                    </span>
                                </Link>
                            ),
                        )}
                    </div>
                </>
            ) : (
                <>
                    <Link
                        href="/system-settings"
                        className="workspace-settings-back"
                    >
                        <ArrowLeft size={16} />
                        Back to Workspace Settings
                    </Link>
                    <section
                        className="workspace-settings-panel"
                    >
                        <header className="workspace-settings-section-heading">
                            <span className="workspace-settings-icon">
                                {meta && <meta.Icon size={24} />}
                            </span>
                            <div>
                                <h2>{meta?.title}</h2>
                                <p>{meta?.description}</p>
                            </div>
                            <span className="workspace-settings-status">
                                {meta?.status}
                            </span>
                        </header>
                        {section === 'automation' ? (
                            <div className="workspace-settings-notice">
                                <Workflow size={22} />
                                <div>
                                    <strong>
                                        Automation & background workers — KIV
                                    </strong>
                                    <p>
                                        Automatic follow-up reminders, contract
                                        expiry reminders, overdue task alerts,
                                        callback scheduling and reminder timing
                                        require the reminder worker integration.
                                        No automatic jobs or messages are
                                        scheduled from this page.
                                    </p>
                                    <Link href="/catalogue-template">
                                        Manage tasks and callbacks manually{' '}
                                        <ArrowRight size={15} />
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <>
                                {section === 'branches' && (
                                    <>
                                        <div className="workspace-settings-toolbar">
                                            <p>
                                                <strong>
                                                    {branches.length} of{' '}
                                                    {branchLimit}
                                                </strong>{' '}
                                                subscription branches used.
                                                Inactive branches still count
                                                toward your limit.
                                            </p>
                                            <button
                                                type="button"
                                                className="workspace-settings-button"
                                                onClick={() =>
                                                    edit({
                                                        id: '',
                                                        name: '',
                                                        address: '',
                                                        contact: '',
                                                        active: true,
                                                    })
                                                }
                                                disabled={
                                                    branches.length >=
                                                    branchLimit
                                                }
                                            >
                                                <Plus size={16} />
                                                Add Branch
                                            </button>
                                        </div>
                                        <div className="workspace-settings-list">
                                            {branches.map((branch) => (
                                                <div
                                                    className="workspace-settings-row"
                                                    key={branch.id}
                                                >
                                                    <GitBranch size={20} />
                                                    <div>
                                                        <strong>
                                                            {branch.name}
                                                            {branch.id ===
                                                            activeBranch
                                                                ? ' · Current branch'
                                                                : ''}
                                                        </strong>
                                                        <p>
                                                            {branch.address ||
                                                                'No address provided'}
                                                            {branch.contact
                                                                ? ` · ${branch.contact}`
                                                                : ''}
                                                        </p>
                                                    </div>
                                                    <span className="workspace-settings-status">
                                                        {branch.active
                                                            ? 'Active'
                                                            : 'Inactive'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="workspace-settings-button"
                                                        aria-label={`Edit ${branch.name}`}
                                                        onClick={() =>
                                                            edit({ ...branch })
                                                        }
                                                    >
                                                        <Pencil size={15} />
                                                        Edit
                                                    </button>
                                                    {branch.active &&
                                                        branch.id !==
                                                            activeBranch &&
                                                        switchableBranches.includes(
                                                            branch.id,
                                                        ) && (
                                                            <button
                                                                type="button"
                                                                className="workspace-settings-button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        '/workspace/branch',
                                                                        {
                                                                            branch_id:
                                                                                branch.id,
                                                                            return_to:
                                                                                'workspace-settings',
                                                                        },
                                                                    )
                                                                }
                                                            >
                                                                Switch Branch{' '}
                                                                <ArrowRight
                                                                    size={15}
                                                                />
                                                            </button>
                                                        )}
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                                {section === 'products' && (
                                    <>
                                        <div className="workspace-settings-toolbar">
                                            <p>
                                                Products are shared with your
                                                organization’s customer and
                                                calling workspaces.
                                            </p>
                                            <button
                                                type="button"
                                                className="workspace-settings-button"
                                                onClick={() => {
                                                    setProductId(null);
                                                    edit(initial);
                                                }}
                                            >
                                                <Plus size={16} />
                                                Add Product
                                            </button>
                                        </div>
                                        <div className="workspace-settings-list">
                                            {products.map((product) => (
                                                <div
                                                    className="workspace-settings-row"
                                                    key={product.id}
                                                >
                                                    <Package size={20} />
                                                    <div>
                                                        <strong>
                                                            {product.name} ·{' '}
                                                            {product.model_code}
                                                        </strong>
                                                        <p>
                                                            {
                                                                product.category
                                                                    .name
                                                            }{' '}
                                                            ·{' '}
                                                            {product.contract_months
                                                                ? `${product.contract_months} months`
                                                                : 'No default contract'}{' '}
                                                            ·{' '}
                                                            {product.is_active
                                                                ? 'Active'
                                                                : 'Inactive'}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="workspace-settings-button"
                                                        onClick={() => {
                                                            setProductId(
                                                                product.id,
                                                            );
                                                            edit({
                                                                name: product.name,
                                                                model_code:
                                                                    product.model_code,
                                                                category:
                                                                    product
                                                                        .category
                                                                        .name,
                                                                monthly_price:
                                                                    product.monthly_price,
                                                                contract_months:
                                                                    product.contract_months ??
                                                                    '',
                                                                description:
                                                                    product.description ??
                                                                    '',
                                                                is_active:
                                                                    product.is_active,
                                                                version:
                                                                    product.version,
                                                            });
                                                        }}
                                                    >
                                                        <Pencil size={15} />
                                                        Edit
                                                    </button>
                                                </div>
                                            ))}
                                            {!products.length && (
                                                <p className="workspace-settings-intro">
                                                    No products configured yet.
                                                </p>
                                            )}
                                        </div>
                                    </>
                                )}
                                {section === 'whatsapp' && (
                                    <>
                                        <div className="workspace-settings-notice">
                                            <ShieldCheck size={20} />
                                            <p>
                                                Templates belong to the current
                                                branch. Messages are prepared
                                                for manual review in the calling
                                                workspace. Automated WhatsApp
                                                delivery is unavailable;
                                                customer permission and Do Not
                                                Call restrictions still apply.
                                            </p>
                                        </div>
                                        <div className="workspace-settings-toolbar">
                                            <p>
                                                Variables: {'{{customer_name}}'}
                                                , {'{{product_name}}'},{' '}
                                                {'{{product_price}}'},{' '}
                                                {'{{product_details}}'},{' '}
                                                {'{{agent_name}}'}
                                            </p>
                                            <button
                                                type="button"
                                                className="workspace-settings-button"
                                                onClick={() => edit(initial)}
                                            >
                                                <Plus size={16} />
                                                Add Template
                                            </button>
                                        </div>
                                        <div className="workspace-settings-list">
                                            {templates.map((t) => (
                                                <div
                                                    className="workspace-settings-row"
                                                    key={t.id}
                                                >
                                                    <MessageCircle size={20} />
                                                    <div>
                                                        <strong>
                                                            {t.title}
                                                        </strong>
                                                        <p>
                                                            {
                                                                categories[
                                                                    t.category as keyof typeof categories
                                                                ]
                                                            }
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="workspace-settings-button"
                                                        onClick={() =>
                                                            edit({ ...t })
                                                        }
                                                    >
                                                        <Pencil size={15} />
                                                        Edit
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                                {(editing ||
                                    ![
                                        'branches',
                                        'products',
                                        'whatsapp',
                                    ].includes(section)) && (
                                    <form
                                        onSubmit={save}
                                        className="workspace-settings-form"
                                    >
                                        {editing && (
                                            <h3>
                                                {section === 'branches'
                                                    ? form.data.id
                                                        ? 'Edit Branch'
                                                        : 'Add Branch'
                                                    : section === 'products'
                                                      ? productId
                                                          ? 'Edit Product'
                                                          : 'Add Product'
                                                      : form.data.id
                                                        ? 'Edit Template'
                                                        : 'Add Template'}
                                            </h3>
                                        )}
                                        {section === 'organization' && (
                                            <>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'name',
                                                        'Organization / Business Name',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'registration_number',
                                                        'Business Registration Number (optional)',
                                                    )}
                                                    {field(
                                                        'email',
                                                        'Business Email',
                                                        'email',
                                                    )}
                                                    {field(
                                                        'phone',
                                                        'Contact Number (international format)',
                                                        'tel',
                                                    )}
                                                    {field(
                                                        'address',
                                                        'Business Address',
                                                        'textarea',
                                                    )}
                                                </div>
                                                <label className="workspace-settings-field">
                                                    <span>
                                                        Company Logo · PNG, JPG
                                                        or WebP, up to 2 MB
                                                    </span>
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp"
                                                        onChange={(e) =>
                                                            form.setData(
                                                                'logo_file',
                                                                e.target
                                                                    .files?.[0] ??
                                                                    null,
                                                            )
                                                        }
                                                    />
                                                    {form.errors.logo_file && (
                                                        <small role="alert">
                                                            {
                                                                form.errors
                                                                    .logo_file
                                                            }
                                                        </small>
                                                    )}
                                                </label>
                                                {preferences.organization
                                                    .logo && (
                                                    <div className="workspace-settings-logo">
                                                        <img
                                                            src={`/system-settings/logo?v=${revision}`}
                                                            alt="Company logo"
                                                        />
                                                        {toggle(
                                                            'remove_logo',
                                                            'Remove company logo',
                                                        )}
                                                    </div>
                                                )}
                                            </>
                                        )}
                                        {section === 'branches' && (
                                            <>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'name',
                                                        'Branch Name',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'contact',
                                                        'Contact Information',
                                                    )}
                                                    {field(
                                                        'address',
                                                        'Branch Address',
                                                        'textarea',
                                                    )}
                                                </div>
                                                {toggle(
                                                    'active',
                                                    'Branch active',
                                                    form.data.id ===
                                                        activeBranch,
                                                )}
                                            </>
                                        )}
                                        {section === 'products' && (
                                            <>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'name',
                                                        'Product Name',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'model_code',
                                                        'Product Model (letters, numbers, hyphen or underscore)',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'category',
                                                        'Product Category',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'monthly_price',
                                                        'Catalog monthly price (MYR)',
                                                        'number',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'contract_months',
                                                        'Contract Duration (months, optional)',
                                                        'number',
                                                    )}
                                                    {field(
                                                        'description',
                                                        'Product Description',
                                                        'textarea',
                                                    )}
                                                </div>
                                                {toggle(
                                                    'is_active',
                                                    'Product active',
                                                )}
                                            </>
                                        )}
                                        {section === 'calling' && (
                                            <>
                                                <div className="workspace-settings-notice">
                                                    <Phone size={20} />
                                                    <p>
                                                        Asterisk is pending
                                                        integration. These
                                                        preferences are saved
                                                        for the workspace; no
                                                        calls or retries are
                                                        started automatically.
                                                        Do Not Call restrictions
                                                        are mandatory and an
                                                        unchecked customer flag
                                                        is never consent.
                                                    </p>
                                                </div>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'mode',
                                                        'Default calling mode',
                                                        'select',
                                                        [
                                                            {
                                                                value: 'manual',
                                                                label: 'Manual · Asterisk automation KIV',
                                                            },
                                                        ],
                                                    )}
                                                    {field(
                                                        'retry_minutes',
                                                        'Call retry interval (minutes)',
                                                        'number',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'max_attempts',
                                                        'Maximum call attempts',
                                                        'number',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'start',
                                                        'Calling hours start',
                                                        'time',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'end',
                                                        'Calling hours end',
                                                        'time',
                                                        undefined,
                                                        true,
                                                    )}
                                                </div>
                                                <fieldset>
                                                    <legend>
                                                        Available call outcomes
                                                    </legend>
                                                    <div className="workspace-settings-checks">
                                                        {Object.entries(
                                                            outcomes,
                                                        ).map(
                                                            ([
                                                                value,
                                                                label,
                                                            ]) => (
                                                                <label
                                                                    key={value}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={(
                                                                            form
                                                                                .data
                                                                                .outcomes as string[]
                                                                        ).includes(
                                                                            value,
                                                                        )}
                                                                        onChange={(
                                                                            e,
                                                                        ) =>
                                                                            form.setData(
                                                                                'outcomes',
                                                                                e
                                                                                    .target
                                                                                    .checked
                                                                                    ? [
                                                                                          ...(form
                                                                                              .data
                                                                                              .outcomes as string[]),
                                                                                          value,
                                                                                      ]
                                                                                    : (
                                                                                          form
                                                                                              .data
                                                                                              .outcomes as string[]
                                                                                      ).filter(
                                                                                          (
                                                                                              v,
                                                                                          ) =>
                                                                                              v !==
                                                                                              value,
                                                                                      ),
                                                                            )
                                                                        }
                                                                    />
                                                                    {label}
                                                                </label>
                                                            ),
                                                        )}
                                                    </div>
                                                </fieldset>
                                                {toggle(
                                                    'respect_dnc',
                                                    'Always enforce Do Not Call restrictions',
                                                    true,
                                                )}
                                            </>
                                        )}
                                        {section === 'whatsapp' && (
                                            <>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'title',
                                                        'Template Name',
                                                        'text',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'category',
                                                        'Template Type',
                                                        'select',
                                                        Object.entries(
                                                            categories,
                                                        ).map(
                                                            ([
                                                                value,
                                                                label,
                                                            ]) => ({
                                                                value,
                                                                label,
                                                            }),
                                                        ),
                                                    )}
                                                </div>
                                                {field(
                                                    'body',
                                                    'Message Template',
                                                    'textarea',
                                                    undefined,
                                                    true,
                                                )}
                                            </>
                                        )}
                                        {section === 'notifications' && (
                                            <>
                                                <div className="workspace-settings-notice">
                                                    <Bell size={20} />
                                                    <p>
                                                        Choose which reminders
                                                        your workspace will use.
                                                        Delivery workers and
                                                        notification channels
                                                        remain KIV. Saving
                                                        preferences does not
                                                        send messages or disable
                                                        essential account and
                                                        payment emails.
                                                    </p>
                                                </div>
                                                {Object.entries({
                                                    tasks: 'Task reminders',
                                                    follow_up:
                                                        'Customer follow-up reminders',
                                                    callback:
                                                        'Callback reminders',
                                                    overdue:
                                                        'Overdue task notifications',
                                                    expiry: 'Contract expiry notifications',
                                                }).map(([key, label]) =>
                                                    toggle(key, label),
                                                )}
                                                {toggle(
                                                    'email',
                                                    'Email reminder delivery · KIV',
                                                    true,
                                                )}
                                                {toggle(
                                                    'in_app',
                                                    'In-app reminder delivery · KIV',
                                                    true,
                                                )}
                                            </>
                                        )}
                                        {section === 'regional' && (
                                            <>
                                                <div className="workspace-settings-form-grid">
                                                    {field(
                                                        'timezone',
                                                        'Workspace Timezone',
                                                        'select',
                                                        timezones.map(
                                                            (value) => ({
                                                                value,
                                                                label: value,
                                                            }),
                                                        ),
                                                    )}
                                                    {field(
                                                        'date_format',
                                                        'Date Format',
                                                        'select',
                                                        [
                                                            'DD/MM/YYYY',
                                                            'MM/DD/YYYY',
                                                            'YYYY-MM-DD',
                                                        ].map((value) => ({
                                                            value,
                                                            label: value,
                                                        })),
                                                    )}
                                                    {field(
                                                        'time_format',
                                                        'Time Format',
                                                        'select',
                                                        [
                                                            {
                                                                value: '12',
                                                                label: '12-hour',
                                                            },
                                                            {
                                                                value: '24',
                                                                label: '24-hour',
                                                            },
                                                        ],
                                                    )}
                                                    {field(
                                                        'currency',
                                                        'Currency Display',
                                                        'select',
                                                        [
                                                            {
                                                                value: 'MYR',
                                                                label: 'MYR — Malaysian Ringgit',
                                                            },
                                                        ],
                                                    )}
                                                    {field(
                                                        'start',
                                                        'Business operating hours start',
                                                        'time',
                                                        undefined,
                                                        true,
                                                    )}
                                                    {field(
                                                        'end',
                                                        'Business operating hours end',
                                                        'time',
                                                        undefined,
                                                        true,
                                                    )}
                                                </div>
                                                <fieldset>
                                                    <legend>
                                                        Business working days
                                                    </legend>
                                                    <div className="workspace-settings-checks">
                                                        {days.map((day) => (
                                                            <label key={day}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(
                                                                        form
                                                                            .data
                                                                            .days as string[]
                                                                    ).includes(
                                                                        day,
                                                                    )}
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        form.setData(
                                                                            'days',
                                                                            e
                                                                                .target
                                                                                .checked
                                                                                ? [
                                                                                      ...(form
                                                                                          .data
                                                                                          .days as string[]),
                                                                                      day,
                                                                                  ]
                                                                                : (
                                                                                      form
                                                                                          .data
                                                                                          .days as string[]
                                                                                  ).filter(
                                                                                      (
                                                                                          d,
                                                                                      ) =>
                                                                                          d !==
                                                                                          day,
                                                                                  ),
                                                                        )
                                                                    }
                                                                />
                                                                {day}
                                                            </label>
                                                        ))}
                                                    </div>
                                                </fieldset>
                                                <p className="workspace-settings-intro">
                                                    Timestamps remain stored in
                                                    UTC. Workspace date and time
                                                    display uses these regional
                                                    preferences.
                                                </p>
                                            </>
                                        )}
                                        {Object.keys(form.errors).length >
                                            0 && (
                                            <div
                                                className="workspace-settings-errors"
                                                role="alert"
                                            >
                                                {Object.entries(
                                                    form.errors,
                                                ).map(([key, error]) => (
                                                    <p key={key}>{error}</p>
                                                ))}
                                            </div>
                                        )}
                                        <div className="workspace-settings-form-actions">
                                            {editing && (
                                                <button
                                                    type="button"
                                                    className="workspace-settings-button"
                                                    onClick={() =>
                                                        setEditing(false)
                                                    }
                                                >
                                                    <X aria-hidden="true" />
                                                    Cancel
                                                </button>
                                            )}
                                            <button
                                                className="workspace-settings-button is-primary"
                                                disabled={form.processing}
                                            >
                                                <Save size={16} />
                                                {form.processing
                                                    ? 'Saving…'
                                                    : 'Save Changes'}
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
