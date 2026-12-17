import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { login } from './support/login';
const accounts = JSON.parse(
    readFileSync('.local/subscriber-browser-credentials.json', 'utf8'),
) as Record<'active' | 'pending', { email: string; password: string }>;
const palette = {
    light: { background: 'rgb(197, 214, 218)', surface: 'rgb(229, 234, 242)' },
    dark: { background: 'rgb(11, 29, 38)', surface: 'rgb(16, 35, 45)' },
};

test('public pages are fixed dark regardless of saved browser preference and OS appearance', async ({
    page,
}) => {
    await page.addInitScript(() => localStorage.setItem('appearance', 'light'));
    await page.emulateMedia({ colorScheme: 'light' });
    for (const path of [
        '/',
        '/login',
        '/super-admin/login',
        '/pricing',
        '/forgot-password',
        '/reset-password/test-token',
        '/legal/terms',
        '/legal/privacy',
    ]) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme-scope',
            'public',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
        expect(
            await page.evaluate(
                () => getComputedStyle(document.body).backgroundColor,
            ),
        ).toBe(palette.dark.background);
        for (const width of [1440, 390, 320]) {
            await page.setViewportSize({ width, height: 1000 });
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
        }
    }
});

test('active test subscriber has isolated paid-feature access in both themes with accessible card effects', async ({
    page,
}) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/login');
    await page.locator('#email').fill(accounts.active.email);
    await page.locator('#password').fill(accounts.active.password);
    await page.locator('[data-test=login-button]').click();
    await page.waitForURL('**/dashboard');
    for (const mode of ['light', 'dark'] as const) {
        await page.goto('/dashboard');
        await page
            .getByRole('radiogroup', { name: 'Sidebar appearance' })
            .getByRole('radio', {
                name: mode === 'light' ? 'Light' : 'Dark',
                exact: true,
            })
            .click();
        for (const path of [
            '/dashboard',
            '/customers',
            '/products',
            '/catalogue-template',
            '/agents',
            '/reports',
            '/system-settings',
            '/auto-dialing',
            '/settings/profile',
            '/settings/security',
            '/billing',
        ]) {
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                mode,
            );
            expect(
                await page.evaluate(
                    () => getComputedStyle(document.body).backgroundColor,
                ),
            ).toBe(palette[mode].background);
            await expect(page.locator('body')).not.toContainText(
                'Server Error',
            );
            if (path === '/customers') {
                await page
                    .getByRole('button', { name: 'Add Customer', exact: true })
                    .click();
                await expect(page.getByRole('dialog')).toHaveCSS(
                    'background-color',
                    palette[mode].surface,
                );
                await page.keyboard.press('Escape');
            }
            if (path === '/dashboard')
                for (const width of [1440, 390]) {
                    await page.setViewportSize({ width, height: 1000 });
                    expect(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                innerWidth,
                        ),
                    ).toBe(true);
                    await page.screenshot({
                        path: `design/previews/theme-${mode}-dashboard-${width}.png`,
                        fullPage: true,
                    });
                }
            await page.setViewportSize({ width: 1440, height: 1000 });
        }
    }
    await page.goto('/dashboard');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Banner hover: the card stays put, its border firms up and the signal rings spread.
    const card = page.locator('.hq-banner.interactive-card');
    const ring = card.locator('.hq-banner-signal i').last();
    const restingBorder = await card.evaluate(
        (el) => getComputedStyle(el).borderTopColor,
    );
    await card.hover();
    await expect
        .poll(() => ring.evaluate((el) => getComputedStyle(el).transform))
        .not.toBe('none');
    await expect
        .poll(() => card.evaluate((el) => getComputedStyle(el).borderTopColor))
        .not.toBe(restingBorder);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(card).toHaveCSS('transform', 'none');
    await expect(ring).toHaveCSS('transform', 'none');
    await page.mouse.move(0, 0);
    await card.getByRole('link').focus();
    await expect
        .poll(() => card.evaluate((el) => getComputedStyle(el).borderTopColor))
        .not.toBe(restingBorder);
    await expect(page.locator('.hq-stat').first()).toHaveClass(/animated-card/);
    await page.goto('/billing');
    await expect(
        page.getByText('Internal test entitlement — no payment or invoice', {
            exact: false,
        }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(errors).toEqual([]);
});

test('unsubscribed fixture signs in to billing and is restricted from paid pages', async ({
    page,
}) => {
    await page.goto('/login');
    await page.locator('#email').fill(accounts.pending.email);
    await page.locator('#password').fill(accounts.pending.password);
    await page.locator('[data-test=login-button]').click();
    await page.waitForURL('**/billing');
    for (const path of [
        '/dashboard',
        '/customers',
        '/catalogue-template',
        '/auto-dialing',
    ]) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/billing$/);
    }
    await page
        .getByRole('link', { name: 'Select a plan / renew / change plan' })
        .click();
    await expect(page).toHaveURL(/\/pricing$/);
});

test('Super Admin shares both palettes without needing a subscription', async ({
    page,
}) => {
    await login(page, '.local/e2e-platform-login.json');
    for (const mode of ['light', 'dark'] as const) {
        await page.goto('/super-admin');
        await expect(
            page
                .getByRole('navigation', { name: 'Main navigation' })
                .getByRole('link', { name: 'Platform Overview', exact: true }),
        ).toHaveAttribute('data-active', 'true');
        await page
            .getByRole('radiogroup', { name: 'Sidebar appearance' })
            .getByRole('radio', {
                name: mode === 'light' ? 'Light' : 'Dark',
                exact: true,
            })
            .click();
        for (const path of [
            '/super-admin',
            '/platform/subscribers',
            '/platform/plans',
            '/platform/payments',
            '/platform/configuration',
        ]) {
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                mode,
            );
            await expect(page.locator('.hq-shell')).toHaveCSS(
                'background-color',
                palette[mode].background,
            );
            if (path === '/super-admin')
                await page.screenshot({
                    path:
                        'design/previews/theme-' +
                        mode +
                        '-super-admin-dashboard.png',
                    fullPage: true,
                });
        }
    }
});
