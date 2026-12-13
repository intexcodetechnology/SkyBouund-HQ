import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('Subscriber Billing keeps the responsive Profile settings shell in both themes', async ({
    page,
}) => {
    test.setTimeout(120000);
    const portal = 'subscriber';
    await login(page);
    await page
        .getByRole('link', { name: 'Account settings', exact: true })
        .click();
    const settings = page.getByRole('navigation', {
        name: 'Settings',
        exact: true,
    });
    await settings.getByRole('link', { name: 'Billing', exact: true }).click();
    for (const theme of ['Light', 'Dark']) {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.getByRole('radio', { name: theme, exact: true }).click();
        for (const width of [1920, 820, 390, 320]) {
            await page.setViewportSize({ width, height: 1000 });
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
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                theme.toLowerCase(),
            );
            await expect(page.locator('.settings-content')).toBeVisible();
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
            if (width === 390) {
                await page.screenshot({
                    path: `design/previews/billing-settings-${portal}-${theme.toLowerCase()}-mobile.png`,
                });
                await page
                    .getByRole('button', {
                        name: 'Open navigation',
                        exact: true,
                    })
                    .click();
                await expect(
                    page
                        .getByRole('navigation', {
                            name: 'Main navigation',
                            exact: true,
                        })
                        .getByRole('link'),
                ).toHaveCount(7);
                await page.keyboard.press('Escape');
            }
        }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
});
