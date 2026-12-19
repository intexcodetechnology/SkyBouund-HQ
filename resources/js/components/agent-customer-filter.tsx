import { router, usePage } from "@inertiajs/react";
export default function AgentCustomerFilter() {
    const page = usePage<{ agentOptions?: { id: number; name: string }[] }>();
    const options = page.props.agentOptions ?? [];
    if (!options.length) return null;
    const params = new URL(page.url, location.origin).searchParams;
    return (
        <label className="mb-4 flex flex-wrap items-center gap-3">
            Assigned agent
            <select
                className="hq-input max-w-sm"
                value={params.get("agent") ?? ""}
                onChange={(e) => {
                    const query = new URLSearchParams(params);
                    query.set("agent", e.target.value);
                    query.delete("page");
                    router.get("/customers", Object.fromEntries(query));
                }}
            >
                <option value="">All authorized customers</option>
                {options.map((a) => (
                    <option value={a.id} key={a.id}>
                        {a.name}
                    </option>
                ))}
            </select>
        </label>
    );
}
