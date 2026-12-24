import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// An explicit credential file keeps this matrix reusable with isolated QA accounts.
const credentialsFile = process.env.LAYOUT_CREDENTIALS_FILE;
const accounts: {role: string; email: string; password: string}[] = credentialsFile
    ? JSON.parse(readFileSync(credentialsFile, 'utf8')).accounts
    : [];
const widths = [1920, 1440, 1366, 1024, 768, 390, 320];
const close = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(0.6);

for (const role of ['super_admin', 'admin', 'agent']) {
    test(`${role} shares responsive workspace and Settings dimensions`, async ({ page }) => {
        test.skip(!credentialsFile, 'Set LAYOUT_CREDENTIALS_FILE to QA credentials for all three roles.');
        test.setTimeout(240000);
        const account = accounts.find(account => account.role === role)!;
        expect(account).toBeTruthy();
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(role === 'super_admin' ? '/super-admin/login' : '/login');
        await page.locator('#email').fill(account.email);
        await page.locator('#password').fill(account.password);
        await page.getByRole('button', { name: 'Sign In', exact: true }).click();
        await page.waitForURL(role === 'super_admin' ? /\/(platform|super-admin)$/ : '**/dashboard');
        const sidebar = page.locator('.hq-sidebar');
        const originalTheme = await page.locator('html').getAttribute('data-theme');
        const mainRoute = role === 'super_admin' ? '/platform' : '/dashboard';
        for (const route of [mainRoute, '/settings/profile']) {
            await page.goto(route);
            for (const theme of ['Light', 'Dark']) {
                await page.setViewportSize({ width: 1440, height: 900 });
                await expect(page.getByRole('button', { name: /Collapse sidebar|Expand sidebar/ })).toBeVisible();
                if (await page.getByRole('button', { name: 'Expand sidebar', exact: true }).count())
                    await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
                await sidebar.getByRole('radio', { name: theme, exact: true }).click();
                await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
                for (const width of widths) {
                    await page.setViewportSize({ width, height: 900 });
                    if (width < 1024) await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
                    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
                    const geometry = await page.evaluate(() => {
                        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
                        const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
                        return {
                            sidebar: box('.hq-sidebar').width, brand: box('.hq-sidebar-top').height,
                            item: box('.hq-nav a').height, itemWidth: box('.hq-nav a').width,
                            icon: box('.hq-nav a svg').width,
                            font: style('.hq-nav a').fontFamily, navSize: style('.hq-nav a').fontSize,
                            footerGap: style('.hq-sidebar-footer').gap,
                            themeHeight: box('.hq-sidebar-appearance').height,
                            toggleHeight: box('.appearance-option').height,
                            mainLeft: box('.hq-main').left,
                            overflow: document.documentElement.scrollWidth > innerWidth,
                            header: document.querySelector('.hq-header') ? box('.hq-header').height : null,
                        };
                    });
                    close(geometry.sidebar, width >= 1024 ? 290 : Math.min(290, width * .89));
                    close(geometry.brand, width >= 1024 ? (route === mainRoute ? Math.min(112, Math.max(72, width * .0585)) : 90) : 64);
                    close(geometry.item, 48); close(geometry.icon, 20);
                    if (width >= 1024) close(geometry.itemWidth, 245);
                    close(geometry.themeHeight, 46); close(geometry.toggleHeight, 36);
                    expect(geometry.footerGap).toBe('8px'); expect(geometry.navSize).toBe('14px');
                    expect(geometry.font).toContain('Manrope'); expect(geometry.overflow).toBe(false);
                    close(geometry.mainLeft, width >= 1024 ? 290 : 0);
                    if (width < 1024) await sidebar.getByRole('button', { name: 'Close sidebar', exact: true }).click();
                    if (route === mainRoute) {
                        close(geometry.header!, width >= 1024 ? Math.min(112, Math.max(72, width * .0585)) : 60);
                        if (width >= 1024) close(geometry.brand, geometry.header!);
                        await expect(page.locator('.hq-header h1')).toHaveCSS('font-size', width <= 640 ? '20px' : '24px');
                        close((await page.locator('.hq-topbar-profile .hq-avatar').boundingBox())!.width, Math.min(36, Math.max(26.4, width * .05)));
                        await page.locator('.hq-content').evaluate(el => { el.scrollTop = 300; });
                        close((await page.locator('.hq-header').boundingBox())!.y, 0);
                        expect(await page.evaluate(() => window.scrollY)).toBe(0);
                        await page.locator('.hq-content').evaluate(el => { el.scrollTop = 0; });
                    } else {
                        await expect(page.locator('.hq-header')).toHaveCount(0);
                        const heading = page.locator('.settings-content-heading');
                        close((await heading.boundingBox())!.height, width >= 1024 ? Math.min(90.4, Math.max(60, width * .0477)) : 60);
                        await expect(heading.locator('h2')).toHaveCSS('font-weight', '600');
                        if (width >= 1024) close((await page.locator('.settings-panel').boundingBox())!.width, Math.min(400, Math.max(192, width * .211)));
                    }
                    console.log(`${role}: ${route} ${theme} ${width}px passed`);
                }
            }
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(mainRoute);
        const independentKey = await page.evaluate(() => {
            const key = `skybound.sidebar.collapsed.user.${document.documentElement.dataset.sidebarUser}.role.unrelated`;
            localStorage.setItem(key, 'false');
            return key;
        });
        await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
        expect(await page.evaluate(key => localStorage.getItem(key), independentKey)).toBe('false');
        await expect(sidebar).toHaveCSS('width', '70px');
        close((await sidebar.locator('.hq-nav a').first().boundingBox())!.width, 53);
        await expect(sidebar.locator('.hq-logo .skybound-icon')).toHaveCSS('width', '32px');
        const key = await page.evaluate(() => `skybound.sidebar.collapsed.user.${document.documentElement.dataset.sidebarUser}.role.${document.documentElement.dataset.sidebarRole}`);
        expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('true');
        await page.reload(); await expect(sidebar).toHaveCSS('width', '70px');
        await expect(sidebar).toHaveCSS('transition-duration', '0s');
        const link = sidebar.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link').first();
        await link.hover(); await expect(page.getByRole('tooltip')).toBeVisible();
        await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
        await sidebar.getByRole('radio', { name: originalTheme === 'light' ? 'Light' : 'Dark', exact: true }).click();
        expect(errors).toEqual([]);
    });
}
