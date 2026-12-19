import { router, usePage } from "@inertiajs/react";
import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ComponentProps,
    type PropsWithChildren,
} from "react";
import { toast } from "sonner";

type Cycle = "monthly" | "yearly";
const CheckoutContext = createContext<{
    cycle: Cycle;
    setCycle: (cycle: Cycle) => void;
}>({ cycle: "monthly", setCycle: () => {} });
const checkoutError = (message: string) =>
    toast.error(message, { id: "checkout-navigation-error" });
let navigating = false;

/** Shared non-visual navigation guard; creating payment sessions remains a backend operation. */
export function startCheckout(cycle?: Cycle, planId?: string) {
    if (navigating) return;
    navigating = true;
    const release = () => {
        navigating = false;
    };
    try {
        router.post(
            "/checkout/start",
            { ...(cycle ? { cycle } : {}), ...(planId ? { plan_id: planId } : {}) },
            {
                showProgress: false,
                onError: (errors) =>
                    checkoutError(
                        errors.checkout ??
                            Object.values(errors)[0] ??
                            "Checkout could not be opened. Please try again.",
                    ),
                onHttpException: () => {
                    release();
                    checkoutError(
                        "Checkout could not be opened. Please refresh the page and try again.",
                    );
                    return false;
                },
                onNetworkError: () => {
                    release();
                    checkoutError("Unable to connect. Check your connection and try again.");
                    return false;
                },
                onFinish: release,
                onCancel: release,
            },
        );
    } catch {
        release();
        checkoutError("Checkout could not be opened. Please try again.");
    }
}

export function PublicCheckoutProvider({ children }: PropsWithChildren) {
    const [cycle, setCycle] = useState<Cycle>("monthly");
    const page = usePage<{ errors: { checkout?: string } }>();
    const error = page.props.errors?.checkout;
    useEffect(() => {
        if (error) checkoutError(error);
    }, [error]);
    return (
        <CheckoutContext.Provider value={{ cycle, setCycle }}>{children}</CheckoutContext.Provider>
    );
}

export function usePlansCheckoutCycle(cycle: Cycle) {
    const { setCycle } = useContext(CheckoutContext);
    useEffect(() => {
        setCycle(cycle);
    }, [cycle, setCycle]);
}

export default function CheckoutLink({
    cycle,
    planId,
    children = "Get Started",
    onClick,
    ...props
}: Omit<ComponentProps<"a">, "href"> & { cycle?: Cycle; planId?: string }) {
    const page = usePage();
    const selected = useContext(CheckoutContext).cycle;
    const interval = cycle ?? (page.url.split(/[?#]/)[0] === "/plans" ? selected : undefined);
    return (
        <a
            {...props}
            href={`/checkout/start?${new URLSearchParams({ ...(interval ? { cycle: interval } : {}), ...(planId ? { plan_id: planId } : {}) })}`}
            onClick={(event) => {
                onClick?.(event);
                if (
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    props.target === "_blank"
                )
                    return;
                event.preventDefault();
                startCheckout(interval, planId);
            }}
        >
            {children}
        </a>
    );
}
