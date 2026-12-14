import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('public pages share one full-width footer with four, two and one responsive columns', async ({ page }) => {
    test.setTimeout(90000);
    for (const path of ['/', '/features', '/plans', '/legal/terms', '/legal/privacy']) {
        await page.goto(path);
        const footer = page.getByRole('contentinfo', { name: 'Public website footer' });
        await expect(page.getByRole('contentinfo')).toHaveCount(1);
        await expect(footer.getByRole('img', { name: 'SkyBound HQ', exact: true })).toBeVisible();
        await expect(footer.getByText('One command centre for your customers, teams, and business operations.')).toBeVisible();
        await expect(footer.getByRole('navigation', { name: 'Footer Account', exact: true }).getByRole('link')).toHaveText(['Subscriber', 'Super Admin']);
        await expect(footer).toContainText(`© ${new Date().getFullYear()} SkyBound HQ. All rights reserved.`);
        await expect(footer.locator('.public-footer-bottom')).toHaveCSS('text-align', 'center');
        await expect(footer.getByRole('radiogroup')).toHaveCount(0);
        for (const [width, columns] of [[1440, 4], [820, 2], [390, 1], [320, 1]]) {
            await page.setViewportSize({ width, height: 1000 });
            await footer.scrollIntoViewIfNeeded();
            expect((await footer.boundingBox())!.width).toBe(width);
            expect(await footer.locator('.public-footer-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(columns);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            if (path === '/plans') await footer.screenshot({ path: `design/previews/public-footer-${width}.png` });
        }
    }
});

test('footer destinations work and both login portals stay footer-free', async ({ page }) => {
    for (const [label, href] of [
        ['Home', '/'], ['Features', '/features'], ['Plans', '/plans'],
        ['Compare Plans', '/plans#compare-plans'], ['Subscriber', '/login'],
        ['Super Admin', '/super-admin/login'], ['Terms & Conditions', '/legal/terms'],
        ['Privacy Policy', '/legal/privacy'],
    ]) {
        await page.goto('/plans');
        const footer = page.locator('.public-footer');
        const link = footer.getByRole('link', { name: label, exact: true });
        await expect(link).toHaveAttribute('href', href);
        await link.click();
        await page.waitForURL(`**${href}`);
        if (href.includes('#')) await expect(page.locator('#compare-title')).toBeInViewport();
        if (href.endsWith('/login')) await expect(page.getByRole('contentinfo')).toHaveCount(0);
    }
    await page.goto('/plans#compare');
    await expect(page.locator('#compare-title')).toBeInViewport();
});

test('footer columns reveal once, preserve keyboard access and respect reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/plans');
    const columns = page.locator('.public-footer-grid > *');
    await expect(columns.first()).toHaveAttribute('data-reveal-state', 'pending');
    expect(await columns.evaluateAll(nodes => nodes.map(el => (el as HTMLElement).style.getPropertyValue('--reveal-delay')))).toEqual(['0ms', '100ms', '200ms', '300ms']);
    await page.locator('.public-footer').scrollIntoViewIfNeeded();
    for (const column of await columns.all()) await expect(column).toHaveAttribute('data-reveal-state', 'shown');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    for (const column of await columns.all()) await expect(column).toHaveAttribute('data-reveal-state', 'shown');
    await page.goto('/features');
    const account = page.getByRole('navigation', { name: 'Footer Account', exact: true });
    await account.getByRole('link', { name: 'Super Admin', exact: true }).focus();
    await expect(account.locator('..')).toHaveAttribute('data-reveal-state', 'shown');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.public-footer [data-reveal-state="pending"]')).toHaveCount(0);
});

test('public footer stays Dark for Light accounts and never enters authenticated dashboards', async ({ page }) => {
    await login(page);
    const saving = page.waitForResponse(r => r.url().endsWith('/settings/appearance') && r.request().method() === 'PATCH');
    await page.getByRole('radiogroup', { name: 'Sidebar appearance', exact: true }).getByRole('radio', { name: 'Light', exact: true }).click();
    await saving;
    await page.goto('/plans');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.public-footer')).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.public-footer')).toHaveCount(0);
    await page.getByRole('radiogroup', { name: 'Sidebar appearance', exact: true }).getByRole('radio', { name: 'Dark', exact: true }).click();
});
