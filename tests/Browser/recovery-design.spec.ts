import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('recovery screens use a centered branded card with no public navigation at every viewport', async ({ page }) => {
    for (const path of ['/forgot-password', '/reset-password/test-token?email=example%40example.test']) {
        await page.goto(path);
        await expect(page.locator('.public-navbar, .public-footer, .hq-sidebar, [role="radiogroup"]')).toHaveCount(0);
        await expect(page.locator('.recovery-logo img')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        for (const width of [1920, 820, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            const card = page.locator('.recovery-card');
            const box = (await card.boundingBox())!;
            expect(box.width).toBeLessThanOrEqual(480);
            expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
            await page.screenshot({ path: `design/previews/recovery-${path.startsWith('/forgot') ? 'forgot' : 'reset'}-${width}.png` });
        }
    }
});

test('forgot password validates, disables submission while loading and displays generic backend confirmation', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Forgot your password?', exact: true })).toBeVisible();
    const email = page.getByLabel('Email address', { exact: true });
    await email.fill('not-an-email');
    expect(await email.evaluate(el => (el as HTMLInputElement).checkValidity())).toBe(false);
    let release!: () => void;
    await page.route('**/forgot-password', async route => {
        if (route.request().method() === 'POST') await new Promise<void>(resolve => { release = resolve; });
        await route.continue();
    });
    await email.fill(`unregistered-recovery-${Date.now()}@example.test`);
    const button = page.getByRole('button', { name: 'Send Reset Link', exact: true });
    await button.click();
    await expect(button).toBeDisabled();
    release();
    await expect(page.getByRole('status')).toHaveText('If an account matches that email address, you will receive a password reset link.');
    await expect(button).toBeEnabled();
    await expect(page.getByRole('link', { name: 'Back to Login', exact: true })).toHaveAttribute('href', '/login');
});

test('Super Admin recovery links retain their portal and reset password controls still work', async ({ page }) => {
    await page.goto('/super-admin/login');
    await page.getByRole('link', { name: 'Forgot password?', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Back to Login', exact: true })).toHaveAttribute('href', '/super-admin/login');
    await page.goto('/reset-password/test-token?email=example%40example.test');
    await expect(page.getByRole('link', { name: 'Back to Login', exact: true })).toHaveAttribute('href', '/super-admin/login');
    await page.locator('#password').fill('ExamplePassword!123');
    await page.getByRole('button', { name: 'Show password', exact: true }).first().click();
    await expect(page.locator('#password')).toHaveAttribute('type', 'text');
});

test('unverified users see the same navigation-free verification layout and existing resend/logout controls', async ({ page }) => {
    const account = JSON.parse(readFileSync('.local/recovery-ui.json', 'utf8'));
    await page.goto('/login');
    await page.locator('#email').fill(account.email);
    await page.locator('#password').fill(account.password);
    await page.getByRole('button', { name: 'Sign in to Workspace', exact: true }).click();
    await page.waitForURL('**/email/verify');
    await expect(page.locator('.public-navbar, .public-footer, .hq-sidebar, [role="radiogroup"]')).toHaveCount(0);
    await expect(page.locator('.recovery-card')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resend verification email', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.screenshot({ path: 'design/previews/recovery-verification.png' });
    await page.getByText('Log out', { exact: true }).click();
    await page.waitForURL(/\/$/);
});
