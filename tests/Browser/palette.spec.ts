import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('new sessions default to the requested dark palette and share it across modules', async ({
    page,
}) => {
    await login(page);
    await expect(page.locator('html')).toHaveClass(/dark/);
    const tokens = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return Object.fromEntries(
            [
                'background',
                'surface',
                'header',
                'sidebar',
                'sidebar-active',
                'primary',
                'border',
                'text-primary',
                'text-secondary',
                'disabled',
            ].map((name) => [
                name,
                style
                    .getPropertyValue(`--${name}`)
                    .trim()
                    .toLowerCase()
                    .replace(
                        /^#([a-f0-9])([a-f0-9])([a-f0-9])$/,
                        (_, r, g, b) => `#${r}${r}${g}${g}${b}${b}`,
                    ),
            ]),
        );
    });
    expect(tokens).toEqual({
        background: '#0b1d26',
        surface: '#10232d',
        header: '#0b1d26',
        sidebar: '#0d2630',
        'sidebar-active': '#19424e',
        primary: '#55d8e7',
        border: '#294956',
        'text-primary': '#f3f7fa',
        'text-secondary': '#9eb8c8',
        disabled: '#29414b',
    });
    await expect(page.locator('.hq-header')).toHaveCSS(
        'background-color',
        'rgb(11, 29, 38)',
    );
    await expect(page.locator('.hq-sidebar')).toHaveCSS(
        'background-color',
        'rgb(13, 38, 48)',
    );
    await page.goto('/customers');
    await expect(page.locator('.hq-panel').first()).toHaveCSS(
        'background-color',
        'rgb(16, 35, 45)',
    );
    await page.screenshot({
        path: 'design/previews/green-teal-dark.png',
        fullPage: true,
    });
    await page.goto('/settings/profile');
    await expect(
        page
            .getByRole('radiogroup', {
                name: 'Sidebar appearance',
                exact: true,
            })
            .getByRole('radio', { name: 'Dark', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
});
