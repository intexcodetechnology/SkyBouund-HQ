import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { login } from './support/login';

test('role-specific account settings preserve the complete main navigation, theme and width', async ({
    page,
}) => {
    test.setTimeout(120000);
    for (const portal of ['subscriber', 'admin']) {
        const credentialsFile =
            portal === 'admin'
                ? '.local/e2e-platform-login.json'
                : '.local/e2e-login.json';
        await login(page, credentialsFile);
        const nav = page.getByRole('navigation', {
            name: 'Main navigation',
            exact: true,
        });
        const expected = await nav.getByRole('link').allTextContents();
        expect(expected.length).toBe(portal === 'admin' ? 10 : 7);
        if (
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .count()
        )
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        for (const theme of ['Light', 'Dark']) {
            await page.getByRole('radio', { name: theme, exact: true }).click();
            await page
                .getByRole('link', { name: 'My Profile', exact: true })
                .click();
            await page.waitForURL('**/settings/profile');
            const header = page.locator('.hq-header');
            await expect(header).toHaveCount(0);
            await expect(page.locator('#settings-page-title')).toHaveText('Profile');
            const headings = await page.locator('.settings-panel-heading h1, .settings-content-heading h2').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().y));
            expect(headings[0]).toBe(headings[1]);
            expect((await page.locator('.settings-shell').boundingBox())!.y).toBe(0);
            await page.locator('.settings-shell').screenshot({
                path: `design/previews/header-clean-${portal}-${theme.toLowerCase()}.png`,
            });
            await expect(nav.getByRole('link')).toHaveText(expected);
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '290px',
            );
            await expect(page.locator('.hq-main')).toHaveCSS(
                'margin-left',
                '290px',
            );
            const settings = page.getByRole('navigation', {
                name: 'Settings',
                exact: true,
            });
            await expect(settings.getByRole('link')).toHaveText(
                portal === 'admin'
                    ? ['Profile', 'Security', 'Appearance']
                    : ['Profile', 'Billing', 'Security', 'Appearance'],
            );
            if (portal === 'subscriber') {
                await settings
                    .getByRole('link', { name: 'Billing', exact: true })
                    .click();
                await page.waitForURL('**/billing');
                await expect(page.locator('#settings-page-title')).toHaveText('Billing');
                await expect(
                    settings.getByRole('link', {
                        name: 'Billing',
                        exact: true,
                    }),
                ).toHaveAttribute('aria-current', 'page');
                await expect(page.locator('.settings-shell')).toHaveCount(1);
                await expect(
                    page.locator('.public-navbar, .billing-header'),
                ).toHaveCount(0);
                await expect(nav.getByRole('link')).toHaveText(expected);
                await expect(page.locator('.hq-sidebar')).toHaveCSS(
                    'width',
                    '290px',
                );
                await expect(page.locator('html')).toHaveAttribute(
                    'data-theme',
                    theme.toLowerCase(),
                );
                await page.screenshot({
                    path: `design/previews/billing-settings-${portal}-${theme.toLowerCase()}.png`,
                });
                await settings
                    .getByRole('link', { name: 'Profile', exact: true })
                    .click();
            }
            await expect(
                settings.getByRole('link', { name: 'Profile', exact: true }),
            ).toHaveAttribute('aria-current', 'page');
            await page.screenshot({
                path: `design/previews/profile-full-navigation-${portal}-${theme.toLowerCase()}.png`,
            });
            await settings
                .getByRole('link', { name: 'Security', exact: true })
                .click();
            await page.waitForURL(/settings\/security|confirm-password/);
            if (page.url().includes('confirm-password')) {
                const credentials = JSON.parse(
                    readFileSync(credentialsFile, 'utf8'),
                );
                await page
                    .getByLabel('Password', { exact: true })
                    .fill(credentials.password);
                await page
                    .getByRole('button', {
                        name: 'Confirm password',
                        exact: true,
                    })
                    .click();
            }
            await expect(nav.getByRole('link')).toHaveText(expected);
            await expect(
                settings.getByRole('link', { name: 'Security', exact: true }),
            ).toHaveAttribute('aria-current', 'page');
            await expect(page.locator('#settings-page-title')).toHaveText('Security');
            await page
                .getByRole('button', { name: 'Collapse sidebar', exact: true })
                .click();
            if (portal === 'subscriber') {
                await settings
                    .getByRole('link', { name: 'Billing', exact: true })
                    .click();
            }
            await page.reload();
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '80px',
            );
            await expect(nav.getByRole('link')).toHaveText(expected);
            await settings
                .getByRole('link', { name: 'Profile', exact: true })
                .click();
            await page.reload();
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '80px',
            );
            await expect(nav.getByRole('link')).toHaveText(expected);
            await nav.getByRole('link').first().click();
            await expect(page.locator('.hq-sidebar')).toHaveCSS(
                'width',
                '80px',
            );
            await expect(nav.getByRole('link').first()).toHaveAttribute(
                'aria-current',
                'page',
            );
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        }
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
});

test('sidebar collapse preferences are isolated by account and restored after switching accounts', async ({
    page,
}) => {
    await login(page);
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    const subscriberId = await page
        .locator('html')
        .getAttribute('data-sidebar-user');
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await login(page, '.local/e2e-platform-login.json');
    const ownerId = await page
        .locator('html')
        .getAttribute('data-sidebar-user');
    expect(ownerId).not.toBe(subscriberId);
    await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '290px');
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await login(page);
    await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '80px');
    await page
        .getByRole('link', { name: 'Account settings', exact: true })
        .click();
    await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '80px');
});
