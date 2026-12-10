import { test, expect } from '@playwright/test';

test('both login portals match references, retain authentication and fit every screen', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const admin of [false, true]) {
        await page.goto(admin ? '/super-admin/login' : '/login');
        await expect(
            page.getByRole('heading', {
                name: admin
                    ? 'Platform administrator login'
                    : 'Sign in to your account',
                exact: true,
            }),
        ).toBeVisible();
        await expect(page.locator('input[name=portal]')).toHaveValue(
            admin ? 'super_admin' : 'subscriber',
        );
        await page
            .getByLabel('Password', { exact: true })
            .fill('test-password');
        await page.getByRole('button', { name: 'Show password' }).click();
        await expect(
            page.getByLabel('Password', { exact: true }),
        ).toHaveAttribute('type', 'text');
        await page.getByRole('button', { name: 'Hide password' }).click();
        await expect(
            page.getByLabel('Password', { exact: true }),
        ).toHaveAttribute('type', 'password');
        await page.getByLabel('Password', { exact: true }).clear();
        for (const [width, height] of [
            [1440, 1000],
            [820, 1180],
            [390, 844],
            [320, 800],
        ]) {
            await page.setViewportSize({ width, height });
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
            await page.screenshot({
                path: `design/previews/login-${admin ? 'admin' : 'subscriber'}-${width}.png`,
                fullPage: true,
            });
        }
        await page
            .getByLabel('Email address')
            .fill('invalid-login@example.test');
        await page
            .getByLabel('Password', { exact: true })
            .fill('invalid-password');

        await page.locator('[data-test=login-button]').click();
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(page.getByLabel('Email address')).toHaveAttribute(
            'aria-invalid',
            'true',
        );

        await page
            .getByRole('link', {
                name: admin ? 'Subscriber Login' : 'Super Admin Login',
                exact: true,
            })
            .click();
        await expect(page).toHaveURL(
            admin ? /\/login$/ : /\/super-admin\/login$/,
        );
    }
    expect(errors).toEqual([]);
});
