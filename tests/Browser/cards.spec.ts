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
async function lift(card: Locator) {
    await expect
        .poll(() =>
            card.evaluate((el) => {
                const transform = getComputedStyle(el).transform;
                return transform === 'none'
                    ? 0
                    : new DOMMatrixReadOnly(transform).m42;
            }),
        )
        .toBe(-2);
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
        await lift(card);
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
        await lift(agent);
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
        await lift(summary);
        await page.goto('/billing');
        const order = page.locator('.billing-grid > .billing-panel').first();
        await order.hover();
        await lift(order);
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
        await lift(metric);
        await page.locator('.platform-metrics').screenshot({
            path: `design/previews/cards-super-admin-${mode.toLowerCase()}.png`,
        });
    }
    const shortcut = page.locator('.platform-shortcuts a').first();
    await shortcut.focus();
    await lift(shortcut);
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
    await lift(banner);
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
