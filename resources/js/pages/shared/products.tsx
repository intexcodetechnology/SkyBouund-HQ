import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import ProductImport from "@/components/product-import";
import {
    ArrowLeft,
    Plus,
    Pencil,
    Trash2,
    LayoutGrid,
    List as ListIcon,
    Rows3,
    ChevronDown,
    Check,
    ImagePlus,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FilterBar, FilterSearch, FilterSummary, type FilterChip } from "@/components/filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Panel,
    PageIntro,
    Field,
    Pagination,
    Empty,
    can,
    useWorkspace,
    type Paginated,
} from "@/components/workspace";
import { ProductCategoryPicker, categoryOptions } from "@/components/product-category-picker";
import { CategoryIcon, StatusBadge } from "@/components/product-visuals";
export type Product = {
    image_url?: string | null;
    id: string;
    name: string;
    model_code: string;
    category: { name: string };
    monthly_price: string;
    description: string | null;
    currency: string;
    is_active: boolean;
    version: number;
};
type Filters = {
    search: string;
    category: string;
    status: string;
    sort: string;
};
type Layout = "tiles" | "list" | "details";
const LAYOUTS: {
    value: Layout;
    label: string;
    hint: string;
    icon: typeof LayoutGrid;
}[] = [
    {
        value: "tiles",
        label: "Tiles",
        hint: "Cards with description",
        icon: LayoutGrid,
    },
    { value: "list", label: "List", hint: "Compact rows", icon: ListIcon },
    {
        value: "details",
        label: "Details",
        hint: "Table with every field",
        icon: Rows3,
    },
];
const SORTS: Record<string, string> = {
    newest: "Newest first",
    oldest: "Oldest first",
    name: "Name (A–Z)",
    price_asc: "Price: low to high",
    price_desc: "Price: high to low",
};
const LAYOUT_KEY = "skybound.catalog-layout";
const defaults = {
    name: "",
    model_code: "",
    category: "",
    monthly_price: "",
    description: "",
    is_active: true,
    version: 1,
};
function price(product: Product) {
    return `${product.currency} ${Number(product.monthly_price).toFixed(2)}`;
}
export default function Products({
    products,
    categories,
    filters,
}: {
    products: Paginated<Product>;
    categories: string[];
    filters: Filters;
}) {
    const { workspace } = useWorkspace();
    const { auth } = usePage<{ auth: { portalRole?: string } }>().props;
    const manage = can("products.manage", workspace);
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<string | null>(null);
    const [removing, setRemoving] = useState<Product | null>(null);
    const [removeError, setRemoveError] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const [loading, setLoading] = useState(false);
    const [layout, setLayout] = useState<Layout>(() => {
        const saved =
            typeof window !== "undefined" ? window.localStorage.getItem(LAYOUT_KEY) : null;
        return saved === "list" || saved === "details" ? saved : "tiles";
    });
    const form = useForm(defaults);
    const first = useRef(true);

    function applyFilters(next: Partial<Filters>) {
        const merged = { ...filters, search, ...next };
        const query = Object.fromEntries(
            Object.entries(merged).filter(
                ([key, value]) => value !== "" && !(key === "sort" && value === "newest"),
            ),
        );
        router.get("/products", query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }
    // Search as the user types, without a request per keystroke.
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const timer = setTimeout(() => applyFilters({ search }), 350);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    function chooseLayout(next: Layout) {
        setLayout(next);
        window.localStorage.setItem(LAYOUT_KEY, next);
    }
    const chips = [
        filters.search && {
            label: `Search: “${filters.search}”`,
            onRemove: () => {
                setSearch("");
                applyFilters({ search: "" });
            },
        },
        filters.category && {
            label: `Category: ${filters.category}`,
            onRemove: () => applyFilters({ category: "" }),
        },
        filters.status && {
            label: `Status: ${filters.status === "active" ? "Active" : "Inactive"}`,
            onRemove: () => applyFilters({ status: "" }),
        },
    ].filter(Boolean) as FilterChip[];
    const filtered = filters.search !== "" || filters.category !== "" || filters.status !== "";

    function edit(product?: Product) {
        setEditing(product?.id ?? null);
        form.clearErrors();
        form.setData(
            product
                ? {
                      name: product.name,
                      model_code: product.model_code,
                      category: product.category.name,
                      monthly_price: product.monthly_price,
                      description: product.description ?? "",
                      is_active: product.is_active,
                      version: product.version,
                  }
                : defaults,
        );
        setOpen(true);
    }
    function submit(e: FormEvent) {
        e.preventDefault();
        const options = { onSuccess: () => setOpen(false) };
        editing ? form.patch(`/products/${editing}`, options) : form.post("/products", options);
    }
    function confirmDelete() {
        if (!removing) return;
        setDeleting(true);
        setRemoveError("");
        router.delete(`/products/${removing.id}`, {
            data: { version: removing.version },
            preserveScroll: true,
            onSuccess: () => setRemoving(null),
            onError: (errors) =>
                setRemoveError(Object.values(errors)[0] ?? "The product could not be deleted."),
            onFinish: () => setDeleting(false),
        });
    }
    function actions(product: Product, compact = false) {
        if (!manage) return null;
        const imageLabel = product.image_url ? "Change image" : "Upload image";
        return (
            <div className="hq-product-actions">
                <Button
                    size="sm"
                    className="hq-edit-button"
                    onClick={() => edit(product)}
                    aria-label={compact ? `Edit ${product.name}` : undefined}
                >
                    <Pencil size={13} />
                    {!compact && "Edit Product"}
                </Button>
                <Button asChild size="sm" variant="outline" className="hq-image-button">
                    <label title={imageLabel}>
                        <ImagePlus size={13} aria-hidden="true" />
                        {!compact && imageLabel}
                        <input
                            className="sr-only"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            aria-label={`Image for ${product.name}`}
                            onChange={(event) => {
                                const image = event.target.files?.[0];
                                if (image)
                                    router.post(
                                        `/products/${product.id}/image`,
                                        { image },
                                        { forceFormData: true, preserveScroll: true },
                                    );
                                event.target.value = "";
                            }}
                        />
                    </label>
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    className="hq-delete-button"
                    onClick={() => {
                        setRemoveError("");
                        setRemoving(product);
                    }}
                    aria-label={`Delete ${product.name}`}
                    title="Delete product"
                >
                    <Trash2 size={13} />
                </Button>
            </div>
        );
    }
    const current = LAYOUTS.find((l) => l.value === layout) ?? LAYOUTS[0];

    return (
        <>
            <Head title="Product Catalog" />
            {(auth.portalRole === "agent" || manage) && (
                <div className="mb-4 flex flex-wrap items-center gap-3">
                    {auth.portalRole === "agent" && (
                        <Button asChild size="sm" variant="ghost" className="group -ml-2.5">
                            <Link href="/catalogue-template">
                                <ArrowLeft
                                    size={14}
                                    aria-hidden="true"
                                    className="transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
                                />
                                Back to Catalogue &amp; Templates
                            </Link>
                        </Button>
                    )}
                    {manage && (
                        <div className="ml-auto flex flex-wrap justify-end gap-3">
                            <ProductImport />
                        </div>
                    )}
                </div>
            )}
            <Panel>
                <PageIntro
                    description="Organisation-wide models and monthly pricing for customer recommendations."
                    action={
                        manage && (
                            <Button className="hq-gold-button" onClick={() => edit()}>
                                <Plus size={15} />
                                Add Product
                            </Button>
                        )
                    }
                />
                <FilterBar className="mt-6" label="Filter products" busy={loading}>
                    <FilterSearch
                        label="Search products"
                        placeholder="Search name, model code or category"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => applyFilters({ search })}
                    />
                    <select
                        aria-label="Filter by category"
                        value={filters.category}
                        data-active={filters.category !== ""}
                        onChange={(e) => applyFilters({ category: e.target.value })}
                    >
                        <option value="">All categories</option>
                        {categoryOptions(categories).map((name) => (
                            <option key={name} value={name}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Filter by status"
                        value={filters.status}
                        data-active={filters.status !== ""}
                        onChange={(e) => applyFilters({ status: e.target.value })}
                    >
                        <option value="">All statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>
                    <select
                        aria-label="Sort products"
                        value={filters.sort}
                        onChange={(e) => applyFilters({ sort: e.target.value })}
                    >
                        {Object.entries(SORTS).map(([value, label]) => (
                            <option key={value} value={value}>
                                Sort: {label}
                            </option>
                        ))}
                    </select>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="hq-toolbar-button">
                                <current.icon size={14} />
                                View: {current.label}
                                <ChevronDown size={13} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="hq-view-menu w-56">
                            <DropdownMenuLabel>Catalog layout</DropdownMenuLabel>
                            {LAYOUTS.map((option) => (
                                <DropdownMenuItem
                                    key={option.value}
                                    onSelect={() => chooseLayout(option.value)}
                                    data-active={layout === option.value}
                                >
                                    <option.icon size={15} />
                                    <span className="grid">
                                        <span>{option.label}</span>
                                        <small className="hq-muted">{option.hint}</small>
                                    </span>
                                    {layout === option.value && (
                                        <Check size={14} className="ml-auto" />
                                    )}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </FilterBar>
                <FilterSummary
                    chips={chips}
                    onClear={() => {
                        setSearch("");
                        applyFilters({ search: "", category: "", status: "" });
                    }}
                >
                    {loading ? (
                        "Updating…"
                    ) : (
                        <>
                            <strong>{products.total.toLocaleString()}</strong> product
                            {products.total === 1 ? "" : "s"}
                        </>
                    )}
                </FilterSummary>

                {layout === "tiles" && (
                    <div className="hq-agent-grid mt-5">
                        {products.data.map((product) => (
                            <article
                                className="hq-agent hq-product-tile animated-card"
                                data-active={product.is_active}
                                key={product.id}
                            >
                                <div className="flex items-center justify-between">
                                    <CategoryIcon category={product.category.name} />
                                    <StatusBadge active={product.is_active} />
                                </div>
                                {product.image_url && (
                                    <img
                                        src={product.image_url}
                                        alt={product.name}
                                        className="my-3 h-40 w-full rounded-lg object-contain"
                                    />
                                )}
                                <h3>{product.name}</h3>
                                <p>
                                    {product.category.name} · {product.model_code}
                                </p>
                                <div className="hq-brand-text my-4 text-lg font-bold">
                                    {price(product)}{" "}
                                    <span className="text-xs font-normal">/ month</span>
                                </div>
                                <p>{product.description || "No description provided."}</p>
                                {actions(product)}
                            </article>
                        ))}
                    </div>
                )}

                {layout === "list" && (
                    <ul className="hq-product-list mt-5">
                        {products.data.map((product) => (
                            <li key={product.id} data-active={product.is_active}>
                                <CategoryIcon category={product.category.name} size="sm" />
                                <div className="min-w-0 flex-1">
                                    <strong>{product.name}</strong>
                                    <small>
                                        {product.category.name} · {product.model_code}
                                    </small>
                                </div>
                                <span className="hq-brand-text text-sm font-bold whitespace-nowrap">
                                    {price(product)}
                                </span>
                                <StatusBadge active={product.is_active} />
                                {actions(product, true)}
                            </li>
                        ))}
                    </ul>
                )}

                {layout === "details" && products.data.length > 0 && (
                    <div className="hq-table-wrap mt-5">
                        <table className="hq-table">
                            <thead>
                                <tr>
                                    {[
                                        "Product",
                                        "Category",
                                        "Model code",
                                        "Price / month",
                                        "Status",
                                        "Description",
                                        ...(manage ? ["Actions"] : []),
                                    ].map((label) => (
                                        <th key={label}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {products.data.map((product) => (
                                    <tr key={product.id}>
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <CategoryIcon
                                                    category={product.category.name}
                                                    size="sm"
                                                />
                                                <span className="hq-name">{product.name}</span>
                                            </div>
                                        </td>
                                        <td>{product.category.name}</td>
                                        <td className="whitespace-nowrap">{product.model_code}</td>
                                        <td className="hq-brand-text font-semibold whitespace-nowrap">
                                            {price(product)}
                                        </td>
                                        <td>
                                            <StatusBadge active={product.is_active} />
                                        </td>
                                        <td className="hq-muted max-w-xs">
                                            {product.description || "—"}
                                        </td>
                                        {manage && <td>{actions(product, true)}</td>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {products.data.length === 0 && (
                    <Empty>
                        {filtered
                            ? "No products match these filters."
                            : "No products in this organisation’s catalog. Add the first model to get started."}
                    </Empty>
                )}
                <Pagination page={products} />
            </Panel>
            <Dialog open={removing !== null} onOpenChange={(value) => !value && setRemoving(null)}>
                <DialogContent className="hq-dialog hq-result-dialog">
                    <DialogHeader>
                        <Trash2
                            size={36}
                            className="hq-result-icon hq-result-fail"
                            aria-hidden="true"
                        />
                        <DialogTitle>Delete {removing?.name}?</DialogTitle>
                        <DialogDescription>
                            This removes {removing?.model_code} from the catalog for every branch.
                            Agents will no longer see it on Auto Dialing. This cannot be undone. To
                            hide it for now, edit the product and untick Active instead.
                        </DialogDescription>
                    </DialogHeader>
                    {removeError && (
                        <p role="alert" className="hq-error">
                            {removeError}
                        </p>
                    )}
                    <div className="hq-form-footer">
                        <Button variant="outline" onClick={() => setRemoving(null)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" disabled={deleting} onClick={confirmDelete}>
                            <Trash2 size={14} />
                            {deleting ? "Deleting…" : "Delete Product"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="hq-dialog">
                    <DialogHeader>
                        <DialogTitle>{editing ? "Edit Product" : "Add Product"}</DialogTitle>
                        <DialogDescription>
                            Product changes are shared across authorised branches in your
                            organisation.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit}>
                        <div className="hq-grid-form">
                            <Field
                                name="category"
                                label="Category"
                                error={form.errors.category}
                                required
                            >
                                <ProductCategoryPicker
                                    key={editing ?? "new"}
                                    id="category"
                                    categories={categories}
                                    value={form.data.category}
                                    onChange={(value) => form.setData("category", value)}
                                />
                            </Field>
                            {(["name", "model_code", "monthly_price"] as const).map((key) => (
                                <Field
                                    key={key}
                                    name={key}
                                    label={
                                        {
                                            name: "Model name",
                                            model_code: "Model code",
                                            monthly_price: "Monthly price (MYR)",
                                        }[key]
                                    }
                                    error={form.errors[key]}
                                >
                                    <Input
                                        required
                                        id={key}
                                        type={key === "monthly_price" ? "number" : "text"}
                                        min={key === "monthly_price" ? 0 : undefined}
                                        step={key === "monthly_price" ? "0.01" : undefined}
                                        value={form.data[key]}
                                        onChange={(e) => form.setData(key, e.target.value)}
                                    />
                                </Field>
                            ))}
                            <div className="hq-span-2">
                                <Field
                                    name="description"
                                    label="Product description"
                                    error={form.errors.description}
                                >
                                    <Textarea
                                        id="description"
                                        value={form.data.description}
                                        onChange={(e) =>
                                            form.setData("description", e.target.value)
                                        }
                                    />
                                </Field>
                            </div>
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    id="is_active"
                                    checked={form.data.is_active}
                                    onCheckedChange={(v) => form.setData("is_active", v === true)}
                                />
                                <label htmlFor="is_active">Active model</label>
                            </div>
                        </div>
                        {form.errors.version && (
                            <p className="hq-error" role="alert">
                                {form.errors.version}
                            </p>
                        )}
                        <div className="hq-form-footer">
                            <Button variant="outline" type="button" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button className="hq-gold-button" disabled={form.processing}>
                                {form.processing ? "Saving…" : "Save Product"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
