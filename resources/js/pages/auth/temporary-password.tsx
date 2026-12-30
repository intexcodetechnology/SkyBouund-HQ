import { Save, LogOut } from "lucide-react";
import { Head, useForm, router } from "@inertiajs/react";
import "../../../css/subscription.css";
export default function TemporaryPassword() {
    const form = useForm({ current_password: "", password: "", password_confirmation: "" });
    return (
        <main className="subscription-screen">
            <Head title="Change temporary password" />
            <section className="subscription-card">
                <h1>Change temporary password</h1>
                <p>Create your own password before using your workspace.</p>
                <form
                    className="subscription-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post("/settings/temporary-password");
                    }}
                >
                    {(["current_password", "password", "password_confirmation"] as const).map(
                        (key) => (
                            <label key={key}>
                                {key === "current_password"
                                    ? "Temporary password"
                                    : key === "password"
                                      ? "New password"
                                      : "Confirm password"}
                                <input
                                    type="password"
                                    autoComplete={
                                        key === "current_password"
                                            ? "current-password"
                                            : "new-password"
                                    }
                                    required
                                    value={form.data[key]}
                                    onChange={(e) => form.setData(key, e.target.value)}
                                />
                                {form.errors[key] && <span role="alert">{form.errors[key]}</span>}
                            </label>
                        ),
                    )}
                    <button className="subscription-button" disabled={form.processing}>
                        <Save aria-hidden="true" />
                        Save Password
                    </button>
                </form>
                <button className="mt-4 underline" type="button" onClick={()=>router.post('/logout')}><LogOut aria-hidden="true" /> Logout</button>
            </section>
        </main>
    );
}
