import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { login } from './support/login';
const account = JSON.parse(
    readFileSync('.local/subscriber-browser-credentials.json', 'utf8'),
).active;
async function subscriber(page: Page) {
    await page.goto('/login');
    await page.locator('#email').fill(account.email);
    await page.locator('#password').fill(account.password);
    await page.locator('[data-test=login-button]').click();
    await page.waitForURL('**/dashboard');
}
async function choose(page: Page, mode: 'Light' | 'Dark') {
    const saving = page.waitForResponse(
        (r) =>
            r.url().endsWith('/settings/appearance') &&
            r.request().method() === 'PATCH',
    );
    await page.getByRole('radio', { name: mode, exact: true }).first().click();
    expect((await saving).status()).toBe(200);
}
async function highlight(card: Locator, expectedLift = 0) {
    await expect
        .poll(() =>
            card.evaluate((el) => {
                const transform = getComputedStyle(el).transform;
                return transform === 'none'
                    ? 0
                    : new DOMMatrixReadOnly(transform).m42;
            }),
        )
        .toBe(expectedLift);
    for (const pseudo of ['::before', '::after']) {
        await expect
            .poll(() =>
                card.evaluate(
                    (el, p) => getComputedStyle(el, p).opacity,
                    pseudo,
                ),
            )
            .toBe('1');
        expect(
            await card.evaluate(
                (el, p) => getComputedStyle(el, p).pointerEvents,
                pseudo,
            ),
        ).toBe('none');
    }
}

test('subscriber metric, report, agent and subscription cards share theme-aware corners and stable layouts', async ({
    page,
}) => {
    test.setTimeout(120000);
    await subscriber(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const mode of ['Dark', 'Light'] as const) {
        await page.goto('/dashboard');
        await choose(page, mode);
        const card = page.locator('.hq-stat').first();
        await expect(card).toHaveClass(/animated-card/);
        const before = await card.evaluate((el) => ({
            width: (el as HTMLElement).offsetWidth,
            height: (el as HTMLElement).offsetHeight,
            top: (el as HTMLElement).offsetTop,
        }));
        await card.hover();
        await highlight(card);
        await expect(card).toHaveCSS(
            'border-top-color',
            mode === 'Dark' ? 'rgb(85, 216, 231)' : 'rgb(0, 99, 113)',
        );
        await expect(card).toHaveCSS(
            'background-color',
            mode === 'Dark' ? 'rgb(18, 48, 59)' : 'rgb(217, 233, 237)',
        );
        expect(
            await card.evaluate((el) => ({
                width: (el as HTMLElement).offsetWidth,
                height: (el as HTMLElement).offsetHeight,
                top: (el as HTMLElement).offsetTop,
            })),
        ).toEqual(before);
        await page.locator('.hq-stats').screenshot({
            path: `design/previews/cards-hover-${mode.toLowerCase()}.png`,
        });
        await page.mouse.move(0, 0);
        await expect(card).toHaveCSS('transform', 'none');
        await expect
            .poll(() =>
                card.evaluate((el) => getComputedStyle(el, '::before').opacity),
            )
            .toBe('0');
        await page.goto('/agents');
        const agent = page.locator('.hq-agent').first();
        await agent.hover();
        await highlight(agent);
        await expect(page.locator('.hq-panel').first()).toHaveCSS(
            'transform',
            'none',
        );
        await page.goto('/reports');
        const summary = page
            .locator('.hq-panel')
            .filter({
                has: page.getByRole('heading', {
                    name: 'Customer CSV',
                    exact: true,
                }),
            })
            .last();
        await summary.hover();
        await highlight(summary);
        await page.goto('/billing');
        const order = page.locator('.billing-grid > .billing-panel').first();
        await order.hover();
        await highlight(order);
    }
    await page.goto('/dashboard');
    await choose(page, 'Dark');
});

test('form and table panels, nested parents and modal contents do not lift', async ({
    page,
}) => {
    await subscriber(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const path of ['/customers', '/tasks', '/reports']) {
        await page.goto(path);
        const panel = page.locator('.hq-panel').first();
        await panel.hover();
        await expect(panel).toHaveCSS('transform', 'none');
        expect(
            await panel.evaluate(
                (el) => getComputedStyle(el, '::before').content,
            ),
        ).toBe('none');
    }
    await page.goto('/customers');
    await page
        .getByRole('button', { name: 'Add Customer', exact: true })
        .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).not.toHaveClass(/animated-card/);
    await page.keyboard.press('Escape');
    await page.goto('/billing');
    const org = page
        .locator('.billing-panel')
        .filter({ has: page.locator('form') })
        .first();
    await org.hover();
    await expect(org).toHaveCSS('transform', 'none');
});

test('Super Admin KPI cards animate and nested shortcut parents remain stationary', async ({
    page,
}) => {
    await login(page, '.local/e2e-platform-login.json');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const mode of ['Light', 'Dark'] as const) {
        await choose(page, mode);
        const metric = page.locator('.platform-metrics .billing-panel').first();
        await metric.hover();
        await highlight(metric);
        await page.locator('.platform-metrics').screenshot({
            path: `design/previews/cards-super-admin-${mode.toLowerCase()}.png`,
        });
    }
    const shortcut = page.locator('.platform-shortcuts a').first();
    await shortcut.focus();
    await highlight(shortcut, -2);
    await expect(shortcut).toHaveCSS('cursor', 'pointer');
    await expect(
        page
            .locator('.billing-panel')
            .filter({ has: page.locator('.platform-shortcuts') }),
    ).toHaveCSS('transform', 'none');
});

test('keyboard focus retains highlights and reduced motion removes all movement', async ({
    page,
}) => {
    await subscriber(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const banner = page.locator('.hq-banner');
    await banner.getByRole('link').focus();
    await highlight(banner);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(banner).toHaveCSS('transform', 'none');
    expect(
        await banner.evaluate((el) => getComputedStyle(el).transitionDuration),
    ).toBe('0s');
    await expect
        .poll(() =>
            banner.evaluate((el) => getComputedStyle(el, '::after').opacity),
        )
        .toBe('1');
    const metric = page.locator('.hq-stat').first();
    await metric.hover();
    await expect(metric).toHaveCSS('transform', 'none');
    await expect
        .poll(() =>
            metric.evaluate((el) => getComputedStyle(el, '::before').opacity),
        )
        .toBe('1');
});

test('touchscreens keep content and controls accessible without hover-only motion', async ({
    browser,
}) => {
    const context = await browser.newContext({
        baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:8001',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
    });
    const page = await context.newPage();
    await subscriber(page);
    const metric = page.locator('.hq-stat').first();
    await metric.tap();
    await expect(metric).toHaveCSS('transform', 'none');
    expect(
        await page.evaluate(
            () => matchMedia('(hover:hover) and (pointer:fine)').matches,
        ),
    ).toBe(false);
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await context.close();
});

test('public promotional and plan cards share corners without movement or false click affordances', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const [path, selectors] of [
        ['/', ['.home-benefits article', '.feature', '.home-security article', '.home-start article', '.login-card']],
        ['/features', ['.features-card']],
        ['/plans', ['.plan']],
    ] as const) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        for (const selector of selectors) {
            const card = page.locator(selector).first();
            await card.scrollIntoViewIfNeeded();
            const before = await card.boundingBox();
            await card.hover();
            await highlight(card);
            await expect(card).toHaveCSS('cursor', 'auto');
            expect(await card.boundingBox()).toEqual(before);
            for (const pseudo of ['::before', '::after']) {
                expect(await card.evaluate((el, p) => {
                    const style = getComputedStyle(el, p);
                    return { width: style.width, height: style.height, filter: style.filter, radius: style.borderRadius };
                }, pseudo)).toEqual({ width: '18px', height: '18px', filter: 'none', radius: '0px' });
            }
            await card.screenshot({ path: `design/previews/card-global-${selector.replaceAll(/[^a-z]/g, '')}.png` });
            await page.mouse.move(0, 0);
            await expect.poll(() => card.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('0');
        }
    }
    const plan = page.locator('.plan').first();
    const select = plan.getByRole('button', { name: 'Select plan', exact: true });
    await select.focus();
    await highlight(plan);
    await select.click();
    await page.waitForURL('**/register');
});

test('profile information and billing summaries share highlights while editors remain stationary', async ({ page }) => {
    await subscriber(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const mode of ['Dark', 'Light'] as const) {
        await choose(page, mode);
        await page.goto('/settings/profile');
        const profile = page.locator('.profile-information-card');
        await profile.hover();
        await highlight(profile);
        await expect(profile).toHaveCSS('cursor', 'auto');
        await expect(page.locator('.settings-edit-card')).toHaveCSS('transform', 'none');
        await page.goto('/billing');
        const summary = page.locator('.billing-grid > .billing-panel').first();
        await summary.hover();
        await highlight(summary);
    }
    await choose(page, 'Dark');
});
