import { Head, useForm } from "@inertiajs/react";
import {
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    UserRound,
    Check,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import PortalLoginLayout from "@/layouts/portal-login-layout";
import "../../../css/agent-setup.css";

type Props = { email: string; agentCode: string; passwordRules: string };

/** Reached from the invitation email: the agent's email is now verified; they choose a name and password. */
export default function AgentSetup({ email, agentCode, passwordRules }: Props) {
    const form = useForm({ name: "", password: "", password_confirmation: "" });
    const [show, setShow] = useState(false);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        // The signed link's query string must come back with the form.
        form.post(window.location.pathname + window.location.search, {
            onFinish: () => form.reset("password", "password_confirmation"),
        });
    };
    return (
        <>
            <Head title="Set up your agent account" />
            <PortalLoginLayout admin={false}>
                <div className="authcard authcard-compact">
                    <div className="pill">
                        <span>EMAIL VERIFIED · AGENT SETUP</span>
                    </div>
                    <h2 id="login-title" tabIndex={-1}>
                        Set up your account
                    </h2>
                    <p className="muted">
                        Choose your name and password. Agent ID <b>{agentCode}</b>.
                    </p>
                    <form className="fields" onSubmit={submit}>
                        <div className="field">
                            <label htmlFor="email">Email address</label>
                            <div className="inputwrap">
                                <Mail className="field-icon" aria-hidden="true" />
                                <input id="email" type="email" value={email} readOnly autoComplete="username" />
                            </div>
                        </div>
                        <div className="field">
                            <label htmlFor="name">Your full name</label>
                            <div className="inputwrap">
                                <UserRound className="field-icon" aria-hidden="true" />
                                <input
                                    id="name"
                                    autoComplete="name"
                                    placeholder="e.g. Nur Aisyah binti Razak"
                                    required
                                    maxLength={255}
                                    value={form.data.name}
                                    onChange={(e) => form.setData("name", e.target.value)}
                                    aria-invalid={!!form.errors.name}
                                />
                            </div>
                            {form.errors.name && (
                                <p className="field-error" role="alert">
                                    {form.errors.name}
                                </p>
                            )}
                        </div>
                        <div className="field-pair">
                        {(["password", "password_confirmation"] as const).map((key) => (
                            <div className="field" key={key}>
                                <label htmlFor={key}>
                                    {key === "password" ? "Password" : "Confirm password"}
                                </label>
                                <div className="inputwrap password">
                                    <LockKeyhole className="field-icon" aria-hidden="true" />
                                    <input
                                        id={key}
                                        type={show ? "text" : "password"}
                                        autoComplete="new-password"
                                        required
                                        value={form.data[key]}
                                        onChange={(e) => form.setData(key, e.target.value)}
                                        aria-invalid={!!form.errors[key]}
                                    />
                                    {key === "password" && (
                                        <button
                                            className="showpass"
                                            type="button"
                                            onClick={() => setShow(!show)}
                                            aria-label={show ? "Hide password" : "Show password"}
                                            aria-pressed={show}
                                        >
                                            {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                                        </button>
                                    )}
                                </div>
                                {form.errors[key] && (
                                    <p className="field-error" role="alert">
                                        {form.errors[key]}
                                    </p>
                                )}
                            </div>
                        ))}
                        </div>
                        {!form.errors.password && <p className="field-hint">{passwordRules}</p>}
                        <button className="loginbtn" type="submit" disabled={form.processing} aria-busy={form.processing}>
                            {form.processing ? (
                                <>
                                    <Spinner /> Saving…
                                </>
                            ) : (
                                <>
                                <Check size={18} aria-hidden="true" /> Finish Setup
                            </>
                            )}
                        </button>
                    </form>
                </div>
            </PortalLoginLayout>
        </>
    );
}
