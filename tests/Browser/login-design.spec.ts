import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('both login portals match references, retain authentication and fit every screen', async ({
    page,
}) => {
    test.setTimeout(120000);
    await page.emulateMedia({ colorScheme: 'light' });
    const cardWidths = new Map<number, number>();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const admin of [false, true]) {
        await page.goto(admin ? '/super-admin/login' : '/login');
        await expect(
            page.getByRole('heading', {
                name: admin
                    ? 'Sign in to Super Admin'
                    : 'Sign in to your account',
                exact: true,
            }),
        ).toBeVisible();
        await expect(
            page.locator('.public-navbar, .hq-sidebar, header, footer'),
        ).toHaveCount(0);
        await expect(page.getByRole('navigation')).toHaveCount(0);
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(
            page.locator('.intro img.skybound-wordmark'),
        ).toHaveAttribute('src', '/brand/skybound-logo-transparent.png?v=sb-5');
        await expect(
            page.getByRole('link', { name: 'Forgot password?' }),
        ).toHaveAttribute('href', /forgot-password\?portal=(super_admin|subscriber)$/);
        await expect(page.locator('a[href="/plans"]')).toHaveCount(
            admin ? 0 : 1,
        );
        if (!admin) {
            await page
                .getByRole('checkbox', { name: 'Remember me', exact: true })
                .check();
            await expect(
                page.getByRole('checkbox', {
                    name: 'Remember me',
                    exact: true,
                }),
            ).toBeChecked();
        }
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
            [1920, 1080],
            [1440, 1000],
            [1024, 768],
            [820, 1180],
            [390, 844],
            [320, 800],
        ]) {
            await page.setViewportSize({ width, height });
            const dimensions = await page.locator('.main').evaluate((el) => ({
                width: el.getBoundingClientRect().width,
                height: el.getBoundingClientRect().height,
                tracks: getComputedStyle(el)
                    .gridTemplateColumns.split(' ')
                    .map(parseFloat),
                formWidth: document
                    .querySelector('.authcard')!
                    .getBoundingClientRect().width,
                outerWidth: document
                    .querySelector('.sky-portal')!
                    .getBoundingClientRect().width,
            }));
            expect(dimensions.outerWidth).toBe(width);
            expect(dimensions.height).toBeGreaterThanOrEqual(height);
            if (width > 900) {
                expect(dimensions.tracks.length).toBe(2);
                expect(
                    dimensions.tracks[0] /
                        (dimensions.tracks[0] + dimensions.tracks[1]),
                ).toBeCloseTo(0.55, 2);
            } else expect(dimensions.tracks.length).toBe(1);
            expect(dimensions.formWidth).toBeLessThanOrEqual(520);
            if (cardWidths.has(width))
                expect(dimensions.formWidth).toBeCloseTo(
                    cardWidths.get(width)!,
                    0,
                );
            else cardWidths.set(width, dimensions.formWidth);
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
    }
    expect(errors).toEqual([]);
});

test('subscriber credentials are rejected by the administrator login portal', async ({
    page,
}) => {
    const subscriber = JSON.parse(
        readFileSync('.local/e2e-login.json', 'utf8'),
    );
    await page.goto('/super-admin/login');
    await page.getByLabel('Email address').fill(subscriber.email);
    await page
        .getByLabel('Password', { exact: true })
        .fill(subscriber.password);
    await page
        .getByRole('button', { name: 'Sign in to Admin Portal', exact: true })
        .click();
    await expect(page.getByRole('alert')).toContainText('restricted');
    await expect(page).toHaveURL(/super-admin\/login$/);
    await expect(page.locator('.hq-shell')).toHaveCount(0);
    await expect(page.locator('.public-navbar')).toHaveCount(0);
});
