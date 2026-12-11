import { test, expect } from '@playwright/test';
import { login } from './support/login';

const gutter = (width: number) => Math.max(16, Math.min(32, width * 0.02));

test('public navbar, landing hero and pricing fill desktop and ultrawide screens with a shared gutter', async ({
    page,
}) => {
    test.setTimeout(120000);
    for (const width of [1440, 1920, 2560, 3440, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const path of ['/', '/pricing']) {
            await page.goto(path);
            const measurements = await page.evaluate(() => {
                const box = (selector: string) => {
                    const r = document
                        .querySelector(selector)!
                        .getBoundingClientRect();
                    return { x: r.x, right: r.right, width: r.width };
                };
                const container = document.querySelector(
                    '.sky-landing .container, .sky-pricing .container',
                )!;
                return {
                    navbar: box('.public-navbar__bar'),
                    logo: box('.public-navbar__brand'),
                    container: {
                        x: container.getBoundingClientRect().x,
                        width: container.getBoundingClientRect().width,
                        padding: parseFloat(
                            getComputedStyle(container).paddingLeft,
                        ),
                    },
                    overflow: document.documentElement.scrollWidth > innerWidth,
                };
            });
            expect(measurements.navbar.width).toBeCloseTo(width, 0);
            expect(measurements.container.width).toBeCloseTo(width, 0);
            expect(measurements.container.x).toBe(0);
            expect(measurements.container.padding).toBeCloseTo(
                gutter(width),
                1,
            );
            expect(measurements.logo.x).toBeCloseTo(gutter(width), 1);
            expect(measurements.overflow).toBe(false);
            if (width >= 1024) {
                const right = await page
                    .getByRole('link', { name: 'Get Started', exact: true })
                    .boundingBox();
                expect(width - right!.x - right!.width).toBeCloseTo(
                    gutter(width),
                    1,
                );
                if (path === '/') {
                    const hero = await page.locator('.hero').boundingBox();
                    const preview = await page
                        .locator('.hero .visual')
                        .boundingBox();
                    expect(hero!.x).toBeCloseTo(gutter(width), 1);
                    expect(hero!.width).toBeCloseTo(
                        width - 2 * gutter(width),
                        0,
                    );
                    expect(preview!.width / hero!.width).toBeGreaterThan(0.44);
                    expect(width - preview!.x - preview!.width).toBeCloseTo(
                        gutter(width),
                        1,
                    );
                }
            }
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                'dark',
            );
            if ([1920, 3440, 390].includes(width))
                await page.screenshot({
                    path: `design/previews/full-width-${path === '/' ? 'landing' : 'pricing'}-${width}.png`,
                });
        }
    }
});

test('billing, legal, registration and login wrappers expand while forms keep readable widths', async ({
    page,
}) => {
    test.setTimeout(90000);
    for (const width of [2560, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const path of ['/legal/terms', '/login', '/super-admin/login']) {
            await page.goto(path);
            const wrapper = page.locator(
                path.includes('login') ? '.sky-portal .wrap' : '.billing-main',
            );
            expect((await wrapper.boundingBox())!.width).toBeCloseTo(width, 0);
            await expect(wrapper).toHaveCSS(
                'padding-left',
                `${gutter(width)}px`,
            );
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth > innerWidth,
                ),
            ).toBe(false);
            if (path.includes('login'))
                expect(
                    (await page.locator('.authcard').boundingBox())!.width,
                ).toBeLessThanOrEqual(520);
        }
        await page.goto('/pricing');
        await page
            .getByRole('button', { name: 'Select plan', exact: true })
            .first()
            .click();
        await page.waitForURL('**/register');
        expect(
            (await page.locator('.billing-main').boundingBox())!.width,
        ).toBeCloseTo(width, 0);
        expect(
            (await page.locator('.billing-form').first().boundingBox())!.width,
        ).toBeLessThanOrEqual(760);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth > innerWidth,
            ),
        ).toBe(false);
    }
});

test('both authenticated portals fill all space after the sidebar and Profile content has no centered cap', async ({
    page,
}) => {
    test.setTimeout(120000);
    for (const portal of ['admin', 'subscriber']) {
        await login(
            page,
            portal === 'admin' ? '.local/e2e-platform-login.json' : undefined,
        );
        if (
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .count()
        )
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        for (const width of [1920, 3440]) {
            await page.setViewportSize({ width, height: 1000 });
            for (const mode of ['Light', 'Dark']) {
                await page
                    .getByRole('radio', { name: mode, exact: true })
                    .click();
                for (const sidebarWidth of [290, 80]) {
                    await expect(page.locator('.hq-sidebar')).toHaveCSS(
                        'width',
                        `${sidebarWidth}px`,
                    );
                    const content = await page
                        .locator('.hq-content')
                        .boundingBox();
                    expect(content!.x).toBe(sidebarWidth);
                    expect(content!.width).toBe(width - sidebarWidth);
                    expect(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth >
                                innerWidth,
                        ),
                    ).toBe(false);
                    await page
                        .getByRole('button', {
                            name:
                                sidebarWidth === 290
                                    ? 'Collapse sidebar'
                                    : 'Expand sidebar',
                            exact: true,
                        })
                        .click();
                }
            }
            await page
                .getByRole('link', { name: 'Account settings', exact: true })
                .click();
            const settings = await page
                .locator('.settings-content')
                .boundingBox();
            const profile = await page
                .locator('.profile-overview')
                .boundingBox();
            expect(profile!.width).toBeCloseTo(
                settings!.width - 2 * gutter(width),
                0,
            );
            if (width === 3440) expect(profile!.width).toBeGreaterThan(2000);
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth > innerWidth,
                ),
            ).toBe(false);
            await page.screenshot({
                path: `design/previews/full-width-profile-${portal}-${width}.png`,
            });
            await page
                .getByRole('navigation', {
                    name: 'Main navigation',
                    exact: true,
                })
                .getByRole('link')
                .first()
                .click();
        }
        if (portal === 'subscriber') {
            await page.goto('/billing');
            const settings = await page
                .locator('.settings-content')
                .boundingBox();
            expect(
                (await page.locator('.account-billing').boundingBox())!.width,
            ).toBeCloseTo(settings!.width - 2 * gutter(3440), 0);
        }
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
});
