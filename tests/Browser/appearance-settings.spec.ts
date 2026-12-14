import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('both portals synchronize Appearance and sidebar controls, keep profile in the footer and hide it only from settings headers', async ({ page }) => {
    test.setTimeout(120000);
    for (const portal of ['subscriber', 'admin'] as const) {
        const credentials = portal === 'admin' ? '.local/e2e-platform-login.json' : undefined;
        await page.setViewportSize({ width: 1440, height: 1000 });
        await login(page, credentials);
        const header = page.locator('.hq-header');
        await expect(header.getByRole('link', { name: 'Account settings', exact: true })).toBeVisible();
        const profile = page.locator('.hq-sidebar-footer').getByRole('link', { name: 'My Profile', exact: true });
        await profile.click();
        await page.waitForURL('**/settings/profile');
        await expect(header.locator('.hq-topbar-profile')).toHaveCount(0);
        const settings = page.getByRole('navigation', { name: 'Settings', exact: true });
        await expect(settings.getByRole('link')).toHaveText(portal === 'admin' ? ['Profile', 'Security', 'Appearance'] : ['Profile', 'Billing', 'Security', 'Appearance']);
        await settings.getByRole('link', { name: 'Appearance', exact: true }).click();
        await page.waitForURL('**/settings/appearance');
        await expect(page.locator('.hq-header')).toHaveCount(0);
        await expect(page.locator('#settings-page-title')).toHaveText('Appearance');
        await expect(settings.getByRole('link', { name: 'Appearance', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(header.locator('.hq-topbar-profile')).toHaveCount(0);
        const appearance = page.getByRole('radiogroup', { name: 'Appearance preference', exact: true });
        const sidebar = page.getByRole('radiogroup', { name: 'Sidebar appearance', exact: true });
        for (const [group, mode] of [[appearance, 'Light'], [sidebar, 'Dark']] as const) {
            const saving = page.waitForResponse(r => r.url().endsWith('/settings/appearance') && r.request().method() === 'PATCH');
            await group.getByRole('radio', { name: mode, exact: true }).click();
            expect((await saving).status()).toBe(200);
            for (const control of [appearance, sidebar]) {
                await expect(control.getByRole('radio')).toHaveText(['Light', 'Dark']);
                await expect(control.getByRole('radio', { name: mode, exact: true })).toHaveAttribute('aria-checked', 'true');
            }
            await expect(page.locator('[data-preview-theme]')).toHaveAttribute('data-preview-theme', mode.toLowerCase());
            await page.reload();
            await expect(page.locator('html')).toHaveAttribute('data-theme', mode.toLowerCase());
            await page.screenshot({ path: `design/previews/account-appearance-${portal}-${mode.toLowerCase()}.png` });
        }
        const footer = page.locator('.hq-sidebar-footer');
        expect((await profile.boundingBox())!.y).toBeLessThan((await sidebar.boundingBox())!.y);
        expect((await sidebar.boundingBox())!.y).toBeLessThan((await footer.getByRole('button', { name: 'Logout', exact: true }).boundingBox())!.y);
        await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
        await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '80px');
        await expect(profile.locator('span')).toBeHidden();
        await page.mouse.move(700, 0);
        await profile.hover();
        await expect(page.getByRole('tooltip')).toHaveText('My Profile');
        await profile.click();
        await page.waitForURL('**/settings/profile');
        await expect(page.getByRole('tooltip')).toHaveCount(0);
        await expect(page.locator('.hq-sidebar')).toHaveCSS('width', '80px');
        await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
        await settings.getByRole('link', { name: 'Appearance', exact: true }).click();
        for (const width of [820, 390, 320]) {
            await page.setViewportSize({ width, height: 1000 });
            await expect(settings.getByRole('link', { name: 'Appearance', exact: true })).toBeVisible();
            await expect(appearance).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            if (width === 390) {
                await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
                await expect(profile).toBeInViewport();
                await page.getByRole('button', { name: 'Close sidebar', exact: true }).click();
                await page.screenshot({ path: `design/previews/account-appearance-${portal}-mobile.png` });
            }
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link').first().click();
        await expect(header.getByRole('link', { name: 'Account settings', exact: true })).toBeVisible();
        await expect(page.locator('.settings-shell')).toHaveCount(0);
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
});
