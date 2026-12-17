import { test, expect } from "@playwright/test";

test("checkout details fits desktop and remains accessible on mobile", async ({ page }) => {
    test.setTimeout(120000);
    await page.goto("/checkout/start?cycle=monthly");
    await expect(
        page.getByRole("heading", { name: "Subscription details", exact: true }),
    ).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator(".checkout-plan-description")).toContainText("monthly");
    await expect(page.locator(".checkout-input-wrap > svg")).toHaveCount(4);
    for (const [width, height] of [
        [1920, 1080],
        [1440, 900],
        [1366, 768],
        [390, 844],
        [320, 700],
    ]) {
        await page.setViewportSize({ width, height });
        const bounds = await page.locator(".subscription-card").evaluate((el) => {
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
            true,
        );
        if (width >= 1366) {
            expect(bounds.width).toBeGreaterThanOrEqual(680);
            expect(bounds.width).toBeLessThanOrEqual(760);
            expect(
                await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight),
            ).toBe(true);
            expect(Math.abs(bounds.x + bounds.width / 2 - width / 2)).toBeLessThan(2);
            expect(Math.abs(bounds.y + bounds.height / 2 - height / 2)).toBeLessThan(2);
        }
        await page.screenshot({
            path: `design/previews/checkout-details-${width}.png`,
            fullPage: true,
        });
    }
    await page.locator("#checkout-name").fill("TEST Checkout Design");
    for (const name of ["Terms & Conditions", "Privacy Policy"]) {
        const link = page.getByRole("link", { name, exact: true });
        await expect(link).toHaveAttribute("target", "_blank");
        const popupPromise = page.waitForEvent("popup");
        await link.click();
        const popup = await popupPromise;
        await popup.waitForLoadState();
        await popup.close();
        await expect(page.locator("#checkout-name")).toHaveValue("TEST Checkout Design");
    }
    await page.reload();
    await expect(page.locator("#checkout-name")).toHaveValue("TEST Checkout Design");
    await page.getByRole("link", { name: "Change billing interval", exact: true }).click();
    await expect(page).toHaveURL(/\/plans$/);
    await page.goto("/checkout/start?cycle=yearly");
    await expect(page.locator(".checkout-plan-description")).toContainText("yearly");
    await expect(page.locator("#checkout-name")).toHaveValue("TEST Checkout Design");
});

test("checkout validates details and continues to test online banking", async ({ page }) => {
    test.setTimeout(90000);
    await page.goto("/checkout/start?cycle=monthly");
    await page.locator("#checkout-name").fill("   ");
    await page.locator("#checkout-email").fill(`checkout-design-${Date.now()}@example.test`);
    await page.locator("#checkout-company").fill("TEST Checkout Workspace");
    await page.getByRole("button", { name: "Choose Payment Method", exact: true }).click();
    await expect(page.locator("#checkout-name-error")).toBeVisible();
    await page.locator("#checkout-name").fill("TEST Checkout Validation");
    await page.getByRole("button", { name: "Choose Payment Method", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Choose your payment method", exact: true }),
    ).toBeVisible();
    await page.locator("input[value=dummy_fpx]").check();
    await page.locator("select").selectOption("Demo Bank A");
    await page.getByRole("button", { name: "Continue to Online Banking", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Simulated bank authorization", exact: true }),
    ).toBeVisible();
    await page.locator("select").selectOption("cancelled");
    await page.getByRole("button", { name: "Authorize Test Payment", exact: true }).click();
    await expect(page.locator("dd[role=status]")).toHaveText("cancelled");
});
