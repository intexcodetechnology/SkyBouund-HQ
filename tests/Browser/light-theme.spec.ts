import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('light content keeps dark navigation across modules and responds to System mode', async ({
    page,
}) => {
    await login(page);
    const themes = page.getByRole('radiogroup', {
        name: 'Sidebar appearance',
        exact: true,
    });
    const sidebar = page.locator('.hq-sidebar');
    const original = await sidebar.evaluate((element) => ({
        background: getComputedStyle(element).backgroundImage,
        color: getComputedStyle(element).color,
    }));
    await themes.getByRole('radio', { name: 'Light', exact: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    expect(
        await sidebar.evaluate((element) => ({
            background: getComputedStyle(element).backgroundImage,
            color: getComputedStyle(element).color,
        })),
    ).toEqual(original);
    await expect(page.locator('.hq-shell')).toHaveCSS(
        'color',
        'rgb(25, 60, 69)',
    );
    expect(
        await page
            .locator('.hq-shell')
            .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(197, 214, 218)');
    await page.screenshot({
        path: 'design/previews/light-theme-dashboard.png',
        fullPage: true,
    });
    for (const url of [
        '/customers',
        '/tasks',
        '/agents',
        '/reports',
        '/system-settings',
        '/auto-dialing',
        '/settings/profile',
        '/settings/appearance',
    ]) {
        await page.goto(url);
        await expect(page.locator('html')).not.toHaveClass(/dark/);
        await expect(sidebar).toHaveCSS('color', 'rgb(243, 247, 250)');
        const panel = page
            .locator(
                '.hq-panel, .profile-information-card, .settings-content > .space-y-6',
            )
            .first();
        if (await panel.count())
            await expect(panel).toHaveCSS(
                'background-color',
                'rgb(229, 234, 242)',
            );
        if (url === '/customers') {
            await page
                .getByRole('button', { name: 'Add Customer', exact: true })
                .click();
            await expect(page.getByRole('dialog')).toHaveCSS(
                'background-color',
                'rgb(229, 234, 242)',
            );
            await expect(page.getByRole('dialog')).toHaveCSS(
                'color',
                'rgb(25, 60, 69)',
            );
            await page.keyboard.press('Escape');
        }
    }
    await page.reload();
    await expect(
        themes.getByRole('radio', { name: 'Light', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.goto('/settings/profile');
    await page.screenshot({
        path: 'design/previews/light-theme-profile.png',
        fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(sidebar).toHaveCSS('color', 'rgb(243, 247, 250)');
    await page.screenshot({
        path: 'design/previews/light-theme-mobile.png',
        fullPage: true,
    });
    await themes.getByRole('radio', { name: 'System', exact: true }).click();
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/dark/);
});
