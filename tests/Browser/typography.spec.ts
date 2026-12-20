import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function signIn(page: Page, admin: boolean) {
    const file = admin
        ? process.env.E2E_ADMIN_CREDENTIALS_FILE ||
          '.local/e2e-platform-login.json'
        : process.env.E2E_CREDENTIALS_FILE || '.local/e2e-login.json';
    const credentials = JSON.parse(readFileSync(file, 'utf8')) as {
        email: string;
        password: string;
    };
    await page.goto(admin ? '/super-admin/login' : '/login');
    await page.locator('#email').fill(credentials.email);
    await page.locator('#password').fill(credentials.password);
    await page
        .getByRole('button', {
            name: admin ? /Sign in/ : 'Sign In',
            exact: !admin,
        })
        .click();
    await page.waitForURL(admin ? /\/(platform|super-admin)$/ : /\/dashboard$/);
}
const subscriberPaths = [
    '/dashboard',
    '/auto-dialing',
    '/catalogue-template',
    '/customers',
    '/agents',
    '/reports',
    '/system-settings',
    '/system-settings/organization',
    '/system-settings/branches',
    '/system-settings/products',
    '/system-settings/calling',
    '/system-settings/whatsapp',
    '/system-settings/notifications',
    '/system-settings/regional',
    '/system-settings/automation',
    '/settings/profile',
    '/settings/security',
    '/settings/appearance',
    '/billing',
];
const adminPaths = [
    '/platform',
    '/platform/subscribers',
    '/platform/organizations',
    '/platform/plans',
    '/platform/subscriptions',
    '/platform/payments',
    '/platform/invoices',
    '/platform/users',
    '/platform/configuration',
    '/platform/audit',
    '/settings/profile',
    '/settings/security',
    '/settings/appearance',
];
test('authenticated portals share Manrope and one type scale, including overlays and both themes', async ({
    page,
}) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width: 1600, height: 1080 });
    const fontErrors: string[] = [];
    page.on('requestfailed', (r) => {
        if (
            /manrope.*woff2/.test(r.url()) &&
            !r.failure()?.errorText.includes('ERR_ABORTED')
        )
            fontErrors.push(r.url());
    });
    for (const admin of [false, true]) {
        await signIn(page, admin);
        for (const path of admin ? adminPaths : subscriberPaths) {
            await page.goto(path);
            await expect(page.locator('.hq-shell')).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme-scope',
                'authenticated',
            );
            expect(
                await page.evaluate(() =>
                    Array.from(document.fonts).some(
                        (f) =>
                            f.family.replaceAll('"', '').replaceAll("'", '') ===
                                'Manrope Variable' && f.status === 'loaded',
                    ),
                ),
            ).toBe(true);
            const mismatch = await page
                .locator(
                    '.hq-shell, .hq-shell :is(h1,h2,h3,a,button,input,select,textarea,label,th,td,pre,code,.hq-mono,.font-mono), [role=dialog], [role=tooltip], [data-sonner-toast]',
                )
                .evaluateAll((elements) =>
                    elements
                        .filter(
                            (el) =>
                                !getComputedStyle(el)
                                    .fontFamily.replaceAll('"', '')
                                    .startsWith('Manrope Variable'),
                        )
                        .map((el) => el.tagName + '.' + el.className),
                );
            expect(mismatch, path).toEqual([]);
            await expect(page.locator('body')).toHaveCSS('font-size', '14px');
            for (const heading of await page.locator('.hq-header h1').all()) {
                await expect(heading).toHaveCSS('font-size', '24px');
                await expect(heading).toHaveCSS('font-weight', '700');
            }
            const nav = page.locator('.hq-nav a').first();
            await expect(nav).toHaveCSS('font-size', '14px');
            await expect(nav).toHaveCSS('font-weight', '500');
            for (const th of await page.locator('th').all()) {
                await expect(th).toHaveCSS('font-size', '12px');
                await expect(th).toHaveCSS('font-weight', '700');
            }
            for (const control of await page
                .locator(
                    'input:not([type=checkbox]):not([type=radio]),select,textarea',
                )
                .all()) {
                await expect(control).toHaveCSS('font-size', '14px');
                await expect(control).toHaveCSS('font-weight', '400');
            }
            if (path === '/dashboard') {
                await expect(page.locator('.hq-stat-value').first()).toHaveCSS(
                    'font-size',
                    '32px',
                );
                await expect(page.locator('.hq-stat-value').first()).toHaveCSS(
                    'font-weight',
                    '700',
                );
            }
            if (path === '/platform')
                await expect(page.locator('.hq-stat-value').first()).toHaveCSS(
                    'font-size',
                    '32px',
                );
            if (path === '/system-settings')
                await expect(
                    page.locator('.workspace-settings-card h2').first(),
                ).toHaveCSS('font-size', '18px');
        }
        await page.goto('/settings/profile');
        for (const mode of ['Light', 'Dark']) {
            await page
                .getByRole('radiogroup', { name: 'Sidebar appearance' })
                .getByRole('radio', { name: mode, exact: true })
                .click();
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                mode.toLowerCase(),
            );
            await page.screenshot({
                path: `design/previews/typography-${admin ? 'admin' : 'subscriber'}-${mode.toLowerCase()}.png`,
            });
        }
        await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '290px');
        await page
            .getByRole('button', { name: 'Collapse sidebar', exact: true })
            .click();
        await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '70px');
        await page
            .getByRole('link', {
                name: admin ? 'Platform Overview' : 'Dashboard',
                exact: true,
            })
            .hover();
        const tooltip = page.getByRole('tooltip').first();
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toHaveCSS('font-size', '12px');
        await page
            .getByRole('button', { name: 'Expand sidebar', exact: true })
            .click();
        if (!admin) {
            await page.goto('/billing');
            await page
                .getByRole('button', { name: 'Manage Plan', exact: true })
                .click();
            const dialog = page.locator('[data-slot=dialog-content]');
            await expect(dialog.locator('[data-slot=dialog-title]')).toHaveCSS(
                'font-size',
                '20px',
            );
            await expect(dialog.locator('button').first()).toHaveCSS(
                'font-size',
                '14px',
            );
            await page.keyboard.press('Escape');
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(admin ? '/platform/audit' : '/reports');
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: `design/previews/typography-${admin ? 'admin' : 'subscriber'}-mobile.png`,
        });
        await page.setViewportSize({ width: 1600, height: 1080 });
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
    expect(fontErrors).toEqual([]);
});
test('public and pre-login screens retain their existing Raleway typography', async ({
    page,
}) => {
    for (const path of [
        '/',
        '/features',
        '/plans',
        '/login',
        '/super-admin/login',
        '/forgot-password',
    ]) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme-scope',
            'public',
        );
        expect(
            await page
                .locator('body')
                .evaluate((el) =>
                    getComputedStyle(el)
                        .fontFamily.replaceAll('"', '')
                        .startsWith('Raleway'),
                ),
            path,
        ).toBe(true);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
    }
});

test('grid-based audit history uses the same readable table typography', async ({
    page,
}) => {
    await signIn(page, true);
    await page.goto('/platform/audit');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.platform-audit-labels')).toHaveCSS(
        'font-size',
        '12px',
    );
    await expect(page.locator('.platform-audit-labels')).toHaveCSS(
        'font-weight',
        '700',
    );
    const row = page.locator('.platform-audit-record').first();
    await expect(row.locator('time').first()).toHaveCSS('font-size', '14px');
    await row.locator('summary').first().click();
    const json = row.locator('.platform-audit-json');
    if (await json.count()) {
        await json.locator('summary').click();
        await expect(json.locator('pre')).toHaveCSS('font-size', '14px');
        expect(
            await json
                .locator('pre')
                .evaluate((el) => getComputedStyle(el).fontFamily),
        ).toContain('Manrope Variable');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/typography-admin-audit-mobile.png',
    });
});
