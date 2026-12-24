import { test, expect } from '@playwright/test';
import { login } from './support/login';

const pages = [
    ['/platform', 'Platform Overview'],
    ['/platform/subscribers', 'Subscribers'],
    ['/platform/organizations', 'Organizations'],
    ['/platform/plans', 'Subscriptions & Plans'],
    ['/platform/subscriptions', 'Subscriptions & Plans'],
    ['/platform/payments', 'Payments & Invoices'],
    ['/platform/invoices', 'Payments & Invoices'],
    ['/platform/users', 'Users'],
    ['/platform/configuration', 'System Configuration / Workspace Settings'],
    ['/platform/audit', 'Audit Logs'],
];

test('Super Admin management has one full-width sidebar while personal settings contain Profile, Security and Appearance', async ({
    page,
}) => {
    test.setTimeout(180000);
    await login(page, '.local/e2e-platform-login.json');
    const navigation = page.getByRole('navigation', {
        name: 'Main navigation',
        exact: true,
    });
    const settings = page.getByRole('navigation', {
        name: 'Settings',
        exact: true,
    });
    for (const theme of ['Light', 'Dark']) {
        await page.setViewportSize({ width: 1920, height: 1000 });
        if (
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .count()
        ) {
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        }
        await page.getByRole('radio', { name: theme, exact: true }).click();
        for (const [path, title] of pages) {
            await page.goto(path);
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '290px',
            );
            await expect(navigation.getByRole('link')).toHaveCount(8);
            await expect(
                navigation.getByRole('link', { name: title, exact: true }),
            ).toHaveAttribute('aria-current', 'page');
            await expect(
                page.locator('.settings-shell, .settings-panel'),
            ).toHaveCount(0);
            await expect(settings).toHaveCount(0);
            await expect(page.locator('.hq-header-title')).toHaveText(title);
            const content = await page.locator('.hq-content').boundingBox();
            expect(content!.x).toBe(290);
            expect(content!.width).toBe(1630);
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
            if (
                [
                    '/platform/plans',
                    '/platform/subscriptions',
                    '/platform/payments',
                    '/platform/invoices',
                ].includes(path)
            ) {
                const body = await page
                    .locator('.platform-management')
                    .boundingBox();
                expect(body!.x).toBe(322);
                expect(body!.width).toBe(1566);
                await page.screenshot({
                    path: `design/previews/super-admin-single-sidebar-${path.split('/').pop()}-${theme.toLowerCase()}.png`,
                });
            }
        }
        await page
            .getByRole('button', { name: 'Collapse sidebar', exact: true })
            .click();
        await page.goto('/platform/payments');
        await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '70px');
        expect((await page.locator('.hq-content').boundingBox())!.x).toBe(80);
        await page
            .getByRole('link', { name: 'Account settings', exact: true })
            .click();
        for (const section of ['Profile', 'Security', 'Appearance']) {
            await settings
                .getByRole('link', { name: section, exact: true })
                .click();
            await expect(settings.getByRole('link')).toHaveText([
                'Profile',
                'Security',
                'Appearance',
            ]);
            await expect(
                settings.getByRole('link', { name: section, exact: true }),
            ).toHaveAttribute('aria-current', 'page');
            await expect(page.locator('.settings-shell')).toHaveCount(1);
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '70px',
            );
            await expect(navigation.getByRole('link')).toHaveCount(8);
            await expect(
                page.getByRole('link', { name: /renew|change plan/i }),
            ).toHaveCount(0);
        }
        await page
            .getByRole('button', { name: 'Expand sidebar', exact: true })
            .click();
        for (const width of [820, 390, 320]) {
            await page.setViewportSize({ width, height: 1000 });
            for (const path of [
                '/platform/plans',
                '/platform/subscriptions',
                '/platform/payments',
                '/platform/invoices',
            ]) {
                await page.goto(path);
                await expect(
                    page.locator('.settings-shell, .settings-panel'),
                ).toHaveCount(0);
                expect(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <= innerWidth,
                    ),
                ).toBe(true);
            }
        }
    }
});

test('grouped navigation keeps plans and invoices reachable without duplicate sidebar entries', async ({ page }) => {
    await login(page, '.local/e2e-platform-login.json');
    const navigation = page.getByRole('navigation', { name: 'Main navigation', exact: true });
    for (const [path, label, destination, target] of [
        ['/platform/subscriptions', 'Subscriptions & Plans', 'Plans', '/platform/plans'],
        ['/platform/payments', 'Payments & Invoices', 'Invoices', '/platform/invoices'],
    ]) {
        await page.goto(path);
        await page.getByRole('navigation', { name: 'Section navigation' })
            .getByRole('link', { name: destination, exact: true }).click();
        await page.waitForURL(`**${target}`);
        await expect(navigation.getByRole('link', { name: label, exact: true }))
            .toHaveAttribute('aria-current', 'page');
        await expect(navigation.locator('a[aria-current="page"]')).toHaveCount(1);
        await expect(page.locator('.hq-header h1')).toHaveCount(1);
    }
});
