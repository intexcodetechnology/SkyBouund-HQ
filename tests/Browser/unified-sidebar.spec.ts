import { test, expect } from '@playwright/test';
import { login } from './support/login';
const portalMenus = {
    admin: [
        'Platform Overview',
        'Subscribers',
        'Organizations',
        'Subscription Plans',
        'Subscriptions',
        'Payments',
        'Invoices',
        'Users',
        'System Configuration',
        'Audit Logs',
    ],
    subscriber: [
        'Dashboard',
        'Auto Dialing',
        'Catalogue & Template',
        'Customer Database',
        'Agent Management',
        'Reports & Analytics',
        'System Settings',
    ],
};

test('both portals share sidebar geometry, hover styling and centered collapsed icons without persistent labels', async ({
    page,
}) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let reference: unknown;
    for (const portal of ['admin', 'subscriber'] as const) {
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
        const sidebar = page.locator('.hq-sidebar'),
            nav = page.getByRole('navigation', {
                name: 'Main navigation',
                exact: true,
            });
        const profileLink = page
            .locator('.hq-header')
            .getByRole('link', { name: 'Account settings', exact: true });
        await expect(profileLink).toBeVisible();
        await expect(page.locator('.hq-header > :last-child')).toHaveClass(
            'hq-topbar-profile',
        );
        await expect(profileLink.locator('.hq-avatar')).toHaveCSS(
            'width',
            '42px',
        );
        await expect(sidebar.locator('.hq-sidebar-profile')).toHaveCount(0);
        await expect(
            page.getByRole('link', { name: 'Account settings', exact: true }),
        ).toHaveCount(1);
        expect((await profileLink.boundingBox())!.x).toBeGreaterThan(
            (await page.locator('.hq-header-title').boundingBox())!.x,
        );
        await profileLink.click();
        await page.waitForURL('**/settings/profile');
        await page.goto(portal === 'admin' ? '/platform' : '/dashboard');
        await expect(sidebar).toHaveCSS('width', '290px');
        await expect(page.locator('.hq-main')).toHaveCSS(
            'margin-left',
            '290px',
        );
        await expect(nav.getByRole('link')).toHaveText(portalMenus[portal]);
        const geometry = await sidebar.evaluate((el) => ({
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
            background: getComputedStyle(el).backgroundImage,
            itemHeight: el.querySelector('.hq-nav a')!.getBoundingClientRect()
                .height,
            icon: el.querySelector('.hq-nav a svg')!.getBoundingClientRect()
                .width,
            gap: getComputedStyle(el.querySelector('.hq-nav')!).gap,
            headerHeight: el
                .querySelector('.hq-brand-header')!
                .getBoundingClientRect().height,
            logo: el
                .querySelector('.hq-brand img')!
                .getBoundingClientRect()
                .toJSON().width,
            font: getComputedStyle(el.querySelector('.hq-nav a')!).fontSize,
            lineHeight: getComputedStyle(el.querySelector('.hq-nav a')!)
                .lineHeight,
            footerHeight: el
                .querySelector('.hq-sidebar-footer')!
                .getBoundingClientRect().height,
            themeHeight: el
                .querySelector('.hq-sidebar-appearance')!
                .getBoundingClientRect().height,
            themeIcon: el
                .querySelector('.appearance-option svg')!
                .getBoundingClientRect().width,
            logoutHeight: el
                .querySelector('.hq-logout')!
                .getBoundingClientRect().height,
        }));
        if (reference) expect(geometry).toEqual(reference);
        else reference = geometry;
        const item = nav.getByRole('link').nth(1);
        const size = await item.boundingBox();
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await item.hover();
        await expect
            .poll(() =>
                item.evaluate((el) => getComputedStyle(el, '::before').opacity),
            )
            .toBe('1');
        expect((await item.boundingBox())!.width).toBe(size!.width);
        await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
        await page.mouse.move(600, 0);
        await expect(nav.getByRole('link').first()).toHaveAttribute(
            'data-active',
            'true',
        );
        await sidebar.screenshot({
            path: `design/previews/sidebar-unified-${portal}-expanded.png`,
        });
        await page
            .getByRole('button', { name: 'Collapse sidebar', exact: true })
            .click();
        await expect(sidebar).toHaveCSS('width', '80px');
        await expect(page.locator('.hq-main')).toHaveCSS('margin-left', '80px');
        await expect(
            page.locator('.hq-topbar-profile .hq-avatar'),
        ).toBeVisible();
        await expect(sidebar.locator('.hq-sidebar-profile')).toHaveCount(0);
        await expect(page.locator('.hq-brand > div:last-child')).toBeHidden();
        await expect(nav.locator('a > span').first()).toBeHidden();
        await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
        const centers = await sidebar.evaluate((el) =>
            Array.from(
                el.querySelectorAll(
                    '.hq-logo,.hq-nav a svg,.appearance-option svg,.hq-logout svg',
                ),
            ).map((icon) => {
                const r = icon.getBoundingClientRect();
                return r.x + r.width / 2;
            }),
        );
        expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(
            1,
        );
        for (const name of portalMenus[portal]) {
            const link = nav.getByRole('link', { name, exact: true });
            await link.hover();
            await expect(page.getByRole('tooltip')).toHaveText(name);
            await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(1);
            await page.mouse.move(600, 0);
            await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
        }
        const profile = page.getByRole('link', {
            name: 'Account settings',
            exact: true,
        });
        await profile.focus();
        await expect(profile).toBeFocused();
        await expect(profile).toHaveAttribute('href', '/settings/profile');
        await page.keyboard.press('Escape');
        await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
        await page.locator('.hq-header h2').click();
        await sidebar.screenshot({
            path: `design/previews/sidebar-unified-${portal}-collapsed.png`,
        });
        await page.reload();
        await expect(sidebar).toHaveCSS('width', '80px');
        await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
        await page
            .getByRole('button', { name: 'Expand sidebar', exact: true })
            .click();
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
    expect(errors).toEqual([]);
});

test('only navigation scrolls while profile and footer remain fixed on short viewports', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await login(page, '.local/e2e-platform-login.json');
    const top = page.locator('.hq-sidebar-top'),
        footer = page.locator('.hq-sidebar-footer'),
        scroll = page.locator('.hq-sidebar-scroll');
    const before = {
        top: await top.boundingBox(),
        footer: await footer.boundingBox(),
    };
    await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await top.boundingBox()).toEqual(before.top);
    expect(await footer.boundingBox()).toEqual(before.footer);
    await expect(
        footer.getByRole('button', { name: 'Logout', exact: true }),
    ).toBeInViewport();
    await expect(scroll).toHaveCSS('scrollbar-width', 'none');
    await scroll.getByRole('link', { name: 'Audit Logs', exact: true }).click();
    await page.waitForURL('**/platform/audit');
    await expect(
        scroll.getByRole('link', { name: 'Audit Logs', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
});

test('mobile drawer preserves labels and footer controls, traps keyboard focus and suppresses tooltips', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await login(page);
    const profile = page.locator('.hq-topbar-profile');
    await expect(profile).toBeVisible();
    await expect(page.locator('.hq-topbar-profile-copy')).toBeHidden();
    const avatar = await profile.boundingBox();
    const title = await page.locator('.hq-header-title').boundingBox();
    expect(avatar!.x).toBeGreaterThan(title!.x + title!.width - 1);
    await profile.click();
    await page.waitForURL('**/settings/profile');
    await page.goto('/dashboard');
    await expect(
        page.getByRole('navigation', { name: 'Main navigation', exact: true }),
    ).toHaveCount(0);
    await page
        .getByRole('button', { name: 'Open navigation', exact: true })
        .click();
    const sidebar = page.getByRole('dialog', { name: 'Workspace navigation' });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.locator('.hq-sidebar-profile')).toHaveCount(0);
    await expect(sidebar.getByRole('radio')).toHaveText(['Light', 'Dark']);
    await expect(
        sidebar.getByRole('button', { name: 'Logout', exact: true }),
    ).toBeInViewport();
    await sidebar.getByRole('link', { name: 'Dashboard', exact: true }).hover();
    await expect(page.locator('.hq-sidebar-tooltip')).toHaveCount(0);
    await sidebar.getByRole('button', { name: 'Logout', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(
        sidebar.getByRole('link', {
            name: 'SkyBound HQ dashboard',
            exact: true,
        }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(
        page.getByRole('button', { name: 'Open navigation', exact: true }),
    ).toBeFocused();
    await page
        .getByRole('button', { name: 'Open navigation', exact: true })
        .click();
    await sidebar
        .getByRole('link', { name: 'Catalogue & Template', exact: true })
        .click();
    await page.waitForURL('**/catalogue-template');
    await expect(
        page.getByRole('dialog', { name: 'Workspace navigation' }),
    ).toHaveCount(0);
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
});

test('both portals reserve exactly 290px or 80px in Light and Dark with identical sidebar spacing', async ({
    page,
}) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1916, height: 916 });
    let reference: unknown;
    for (const portal of ['admin', 'subscriber'] as const) {
        await login(
            page,
            portal === 'admin' ? '.local/e2e-platform-login.json' : undefined,
        );
        const sidebar = page.locator('.hq-sidebar');
        if (
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .count()
        )
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        for (const theme of ['Light', 'Dark']) {
            await sidebar
                .getByRole('radio', { name: theme, exact: true })
                .click();
            await expect(
                sidebar.getByRole('radio', { name: theme, exact: true }),
            ).toHaveAttribute('aria-checked', 'true');
            await expect(page.locator('html')).toHaveAttribute(
                'data-theme',
                theme.toLowerCase(),
            );
            for (const width of [290, 80]) {
                await expect(sidebar).toHaveCSS('width', width + 'px');
                await expect(sidebar).toHaveCSS('min-width', width + 'px');
                await expect(sidebar).toHaveCSS('max-width', width + 'px');
                const geometry = await page.evaluate(() => {
                    const side = document.querySelector('.hq-sidebar')!;
                    const rect = (selector: string) => {
                        const r = document
                            .querySelector(selector)!
                            .getBoundingClientRect();
                        return {
                            x: r.x,
                            y: r.y,
                            width: r.width,
                            height: r.height,
                        };
                    };
                    return {
                        sidebar: rect('.hq-sidebar'),
                        sidebarHeader: rect('.hq-sidebar-top'),
                        pageHeader: rect('.hq-header'),
                        dividers: ['.hq-sidebar-top', '.hq-header'].map(selector => {
                            const style = getComputedStyle(document.querySelector(selector)!);
                            return { width: style.borderBottomWidth, color: style.borderBottomColor };
                        }),
                        main: rect('.hq-main'),
                        row: rect('.hq-nav a'),
                        icon: rect('.hq-nav a svg'),
                        toggle: rect('.hq-collapse-toggle'),
                        footer: rect('.hq-sidebar-footer'),
                        logo: rect(
                            side.getAttribute('data-collapsed') === 'true'
                                ? '.hq-logo'
                                : '.hq-brand img',
                        ),
                        padding: getComputedStyle(
                            document.querySelector('.hq-nav')!,
                        ).paddingLeft,
                        gap: getComputedStyle(
                            document.querySelector('.hq-nav')!,
                        ).gap,
                        overflow:
                            document.documentElement.scrollWidth > innerWidth,
                    };
                });
                expect(geometry.sidebar.height).toBe(916);
                expect(geometry.sidebarHeader.height).toBe(90);
                expect(geometry.pageHeader.height).toBe(90);
                expect(geometry.sidebarHeader.y + geometry.sidebarHeader.height).toBe(
                    geometry.pageHeader.y + geometry.pageHeader.height,
                );
                expect(geometry.dividers[0]).toEqual(geometry.dividers[1]);
                expect(geometry.dividers[0].width).toBe('1px');
                for (const element of [geometry.logo, geometry.toggle]) {
                    expect(element.y).toBeGreaterThanOrEqual(geometry.sidebarHeader.y);
                    expect(element.y + element.height).toBeLessThanOrEqual(
                        geometry.sidebarHeader.y + geometry.sidebarHeader.height - 1,
                    );
                }
                expect(geometry.main.x).toBe(width);
                expect(geometry.row.height).toBe(48);
                expect(geometry.icon.width).toBe(20);
                expect(geometry.padding).toBe(width === 290 ? '22px' : '12px');
                expect(geometry.overflow).toBe(false);
                if (width === 290 && theme === 'Dark')
                    await page.screenshot({
                        path:
                            'design/previews/sidebar-reference-290-' +
                            portal +
                            '.png',
                        animations: 'disabled',
                    });
                // Main page height differs by content; compare only its alignment and width.
                const comparable = {
                    ...geometry,
                    main: { x: geometry.main.x, width: geometry.main.width },
                };
                const key = String(width);
                const references = (reference ||= {}) as Record<
                    string,
                    unknown
                >;
                if (references[key])
                    expect(comparable).toEqual(references[key]);
                else references[key] = comparable;
                await page
                    .getByRole('button', {
                        name:
                            width === 290
                                ? 'Collapse sidebar'
                                : 'Expand sidebar',
                        exact: true,
                    })
                    .click();
            }
        }
        await sidebar
            .getByRole('button', { name: 'Logout', exact: true })
            .click();
        await page.waitForURL(/\/$/);
    }
});
