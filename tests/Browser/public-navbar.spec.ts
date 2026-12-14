import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const links = ['Home', 'Features', 'Plans'];

test('Home Features and Plans share identical desktop navigation with dedicated routes and plan sections', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    const header = page.locator('.public-navbar');
    const nav = page.getByRole('navigation', {
        name: 'Public navigation',
        exact: true,
    });
    await expect(nav.getByRole('link')).toHaveText(links);
    await expect(
        nav.getByRole('link', { name: 'Home', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    const measure = () =>
        header.evaluate((el) => {
            const bar = el.querySelector('.public-navbar__bar')!;
            const r = bar.getBoundingClientRect();
            return {
                x: r.x,
                width: r.width,
                height: r.height,
                background: getComputedStyle(el).backgroundColor,
            };
        });
    const landing = await measure();
    await header.screenshot({
        path: 'design/previews/public-navbar-desktop.png',
    });
    await nav.getByRole('link', { name: 'Features', exact: true }).click();
    await page.waitForURL('**/features');
    await expect(page.locator('.features-grid article')).toHaveCount(6);
    await expect(
        nav.getByRole('link', { name: 'Features', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    expect(await measure()).toEqual(landing);
    await nav.getByRole('link', { name: 'Plans', exact: true }).click();
    await page.waitForURL('**/plans');
    await expect(
        nav.getByRole('link', { name: 'Plans', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    expect(await measure()).toEqual(landing);
    const sections = page.getByRole('navigation', {
        name: 'Plan sections',
        exact: true,
    });
    await sections
        .getByRole('link', { name: 'Compare Plans', exact: true })
        .click();
    await expect(page.locator('#compare')).toBeInViewport();
    await expect(
        nav.getByRole('link', { name: 'Plans', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    expect((await header.boundingBox())?.y).toBe(0);
    await sections.getByRole('link', { name: 'FAQs', exact: true }).click();
    await expect(page.locator('#faq')).toBeInViewport();
    await nav.getByRole('link', { name: 'Home', exact: true }).click();
    await page.waitForURL(/\/$/);
    await header.getByRole('link', { name: 'User Login', exact: true }).click();
    await page.waitForURL('**/login');
    await expect(header).toHaveCount(0);
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await page.goto('/');
    await header
        .getByRole('link', { name: 'Get Started', exact: true })
        .click();
    await page.waitForURL('**/plans');
    expect(errors).toEqual([]);
});

test('tablet and mobile menus expose every option, close with Escape and navigation, and never overflow', async ({
    page,
}) => {
    for (const [width, height] of [
        [820, 1180],
        [390, 844],
        [320, 480],
    ]) {
        await page.setViewportSize({ width, height });
        await page.goto('/');
        const toggle = page.getByRole('button', {
            name: 'Open navigation',
            exact: true,
        });
        await expect(toggle).toBeVisible();
        await expect(
            page.locator('.public-navbar').getByRole('img', { name: 'SkyBound HQ', exact: true }),
        ).toBeVisible();
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await toggle.click();
        const menu = page.getByRole('navigation', {
            name: 'Mobile public navigation',
            exact: true,
        });
        await expect(menu.getByRole('link')).toHaveText([
            ...links,
            'User Login',
            'Get Started',
        ]);
        await expect(page.locator('.public-navbar__mobile')).toHaveCSS(
            'opacity',
            '1',
        );
        await page.screenshot({
            path: `design/previews/public-navbar-mobile-${width}.png`,
        });
        await page.keyboard.press('Escape');
        await expect(
            page.getByRole('button', { name: 'Open navigation', exact: true }),
        ).toBeFocused();
        await page
            .getByRole('button', { name: 'Open navigation', exact: true })
            .click();
        await menu.getByRole('link', { name: 'Plans', exact: true }).click();
        await page.waitForURL('**/plans');
        await expect(
            page.getByRole('button', { name: 'Open navigation', exact: true }),
        ).toHaveAttribute('aria-expanded', 'false');
        await page
            .getByRole('button', { name: 'Open navigation', exact: true })
            .click();
        await menu
            .getByRole('link', { name: 'Get Started', exact: true })
            .scrollIntoViewIfNeeded();
        await expect(
            menu.getByRole('link', { name: 'Get Started', exact: true }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
    }
});

test('recovery and login screens exclude the navbar while registration and legal pages keep it', async ({
    page,
}) => {
    for (const path of [
        '/login',
        '/super-admin/login',
        '/forgot-password',
        '/reset-password/test-token',
        '/legal/terms',
        '/legal/privacy',
    ]) {
        await page.goto(path);
        await expect(page.locator('.public-navbar')).toHaveCount(
            path.startsWith('/legal/') ? 1 : 0,
        );
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
    }
    await page.goto('/pricing');
    await page
        .getByRole('button', { name: 'Select plan', exact: true })
        .first()
        .click();
    await page.waitForURL('**/register');
    await expect(page.locator('.public-navbar')).toHaveCount(1);
});

test('successful owner and active subscriber logins land on dashboards without password confirmation', async ({
    page,
}) => {
    const owner = JSON.parse(
        readFileSync('.local/e2e-platform-login.json', 'utf8'),
    );
    const subscriber = JSON.parse(
        readFileSync('.local/subscriber-browser-credentials.json', 'utf8'),
    ).active;
    for (const [credentials, path, destination] of [
        [owner, '/super-admin/login', '/super-admin'],
        [subscriber, '/login', '/dashboard'],
    ] as const) {
        await page.goto(path);
        await page.locator('#email').fill(credentials.email);
        await page.locator('#password').fill(credentials.password);
        if (path === '/login')
            await page
                .getByRole('checkbox', { name: 'Remember me', exact: true })
                .check();
        await page.locator('[data-test=login-button]').click();
        await page.waitForURL((url) => url.pathname === destination);
        await expect(page.locator('.public-navbar')).toHaveCount(0);
        await expect(
            page.getByRole('heading', {
                name: 'Confirm password',
                exact: true,
            }),
        ).toHaveCount(0);
        await expect(page.locator('.hq-shell')).toBeVisible();
        if (path === '/login')
            expect(
                (await page.context().cookies()).some(
                    (cookie) =>
                        cookie.name.startsWith('remember_web_') &&
                        cookie.expires > 0,
                ),
            ).toBe(true);
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
});
