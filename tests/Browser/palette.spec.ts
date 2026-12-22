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
        background: '#0c0c0c',
        surface: '#161616',
        header: '#111111',
        sidebar: '#0f0f0f',
        'sidebar-active': '#2a2312',
        primary: '#f5b800',
        border: '#2a2a2a',
        'text-primary': '#f5f5f4',
        'text-secondary': '#a8a29e',
        disabled: '#2e2e2e',
    });
    await expect(page.locator('.hq-header')).toHaveCSS(
        'background-color',
        'rgb(17, 17, 17)',
    );
    await expect(page.locator('.hq-sidebar')).toHaveCSS(
        'background-color',
        'rgb(11, 11, 11)',
    );
    await page.goto('/customers');
    await expect(page.locator('.hq-panel').first()).toHaveCSS(
        'background-color',
        'rgb(22, 22, 22)',
    );
    await page.screenshot({
        path: 'design/previews/black-gold-dark.png',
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
