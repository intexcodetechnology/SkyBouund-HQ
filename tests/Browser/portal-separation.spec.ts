import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('owner and subscribers use separate portals, navigation and access boundaries', async ({
    page,
    browser,
}) => {
    test.setTimeout(120000);
    await login(page, '.local/e2e-platform-login.json');
    await expect(
        page.getByRole('heading', {
            name: 'Super Admin Dashboard',
            exact: true,
        }),
    ).toBeVisible();
    await expect(
        page.getByRole('combobox', { name: 'Active branch' }),
    ).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(
        nav.getByRole('link', { name: 'Subscribers', exact: true }),
    ).toBeVisible();
    await expect(
        nav.getByRole('link', { name: 'Customer Database', exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
        path: 'design/previews/super-admin-overview-dark.png',
        fullPage: true,
    });
    for (const [name, url] of [
        ['Subscribers', 'subscribers'],
        ['Users', 'users'],
        ['Subscription Plans', 'plans'],
        ['Payments', 'payments'],
        ['Invoices', 'invoices'],
        ['Audit Logs', 'audit'],
        ['System Configuration', 'configuration'],
    ] as const) {
        await nav.getByRole('link', { name, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/platform/${url}$`));
        await expect(
            nav.getByRole('link', { name, exact: true }),
        ).toHaveAttribute('aria-current', 'page');
    }
    await page.goto('/billing/checkout');
    await expect(page).toHaveURL(/\/platform$/);
    await page
        .getByRole('radiogroup', { name: 'Sidebar appearance', exact: true })
        .getByRole('radio', { name: 'Light', exact: true })
        .click();
    await page.screenshot({
        path: 'design/previews/super-admin-overview-light.png',
        fullPage: true,
    });
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '72px');
    await nav.getByRole('link', { name: 'Payments', exact: true }).hover();
    await expect(page.getByRole('tooltip')).toHaveText('Payments');
    await page.screenshot({
        path: 'design/previews/super-admin-collapsed.png',
        fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(
        nav.getByRole('link', { name: 'Subscribers', exact: true }),
    ).toBeVisible();
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/super-admin-mobile.png',
        fullPage: true,
    });

    const subscriberContext = await browser.newContext({
        baseURL: 'http://127.0.0.1:8001',
    });
    const subscriber = await subscriberContext.newPage();
    await login(subscriber);
    await expect(subscriber).toHaveURL(/\/dashboard$/);
    const subscriberNav = subscriber.getByRole('navigation', {
        name: 'Main navigation',
    });
    await expect(
        subscriberNav.getByRole('link', {
            name: 'Customer Database',
            exact: true,
        }),
    ).toBeVisible();
    await expect(
        subscriberNav.getByRole('link', {
            name: 'Platform Overview',
            exact: true,
        }),
    ).toHaveCount(0);
    expect((await subscriber.request.get('/platform')).status()).toBe(403);
    expect(
        (await subscriber.request.get('/platform/configuration')).status(),
    ).toBe(403);
    expect((await page.request.get('/customers')).status()).toBe(403);
    await subscriberContext.close();
});
