import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
async function login(page: Page, admin: boolean) {
    const c = JSON.parse(
        readFileSync(
            admin
                ? process.env.E2E_ADMIN_CREDENTIALS_FILE ||
                      '.local/e2e-platform-login.json'
                : process.env.E2E_CREDENTIALS_FILE || '.local/e2e-login.json',
            'utf8',
        ),
    );
    await page.goto(admin ? '/super-admin/login' : '/login');
    await page.locator('#email').fill(c.email);
    await page.locator('#password').fill(c.password);
    await page
        .getByRole('button', {
            name: admin ? /Sign in/ : 'Sign in to Workspace',
            exact: !admin,
        })
        .click();
    await page.waitForURL(admin ? /\/(platform|super-admin)$/ : /\/dashboard$/);
}
async function cardStyle(page: Page) {
    return page
        .locator('.hq-stat')
        .first()
        .evaluate((card) => {
            const c = getComputedStyle(card);
            const label = getComputedStyle(
                card.querySelector('.hq-stat-label')!,
            );
            const value = getComputedStyle(
                card.querySelector('.hq-stat-value')!,
            );
            const note = getComputedStyle(card.querySelector('.hq-stat-note')!);
            return {
                background: c.background,
                shadow: c.boxShadow,
                border: c.border,
                radius: c.borderRadius,
                padding: c.padding,
                height: c.height,
                width: c.width,
                label: [
                    label.fontFamily,
                    label.fontSize,
                    label.fontWeight,
                    label.textTransform,
                ],
                value: [
                    value.fontFamily,
                    value.fontSize,
                    value.fontWeight,
                    value.color,
                    value.lineHeight,
                ],
                note: [note.fontSize, note.fontWeight, note.color],
            };
        });
}
async function accent(page: Page) {
    const card = page.locator('.hq-stat').first();
    await page.mouse.move(0, 0);
    await expect
        .poll(() =>
            card.evaluate((el) =>
                parseFloat(getComputedStyle(el, '::before').width),
            ),
        )
        .toBe(28);
    await card.hover();
    await expect
        .poll(() =>
            card.evaluate((el) =>
                parseFloat(getComputedStyle(el, '::before').width),
            ),
        )
        .toBeGreaterThan(100);
    return card.evaluate((el) => {
        const s = getComputedStyle(el, '::before');
        return {
            width: s.width,
            height: s.height,
            left: s.left,
            top: s.top,
            color: s.backgroundColor,
            border: getComputedStyle(el).borderColor,
            transition: s.transitionDuration,
        };
    });
}
test('overview and subscriber dashboard share exact KPI card presentation and statistics', async ({
    browser,
}) => {
    test.setTimeout(150000);
    const sub = await browser.newPage({
            viewport: { width: 1600, height: 1080 },
        }),
        admin = await browser.newPage({
            viewport: { width: 1600, height: 1080 },
        });
    try {
        await login(sub, false);
        await login(admin, true);
        await admin.goto('/platform');
        await expect(sub.locator('.hq-stat')).toHaveCount(4);
        await expect(admin.locator('.hq-stat')).toHaveCount(8);
        await expect(
            admin.locator('.platform-metric-symbol,.platform-metric-rule'),
        ).toHaveCount(0);
        const props = await admin.locator('#app').getAttribute('data-page');
        if (props) {
            const metrics = JSON.parse(props).props.metrics;
            const expected = [
                metrics.subscribers,
                metrics.active_subscriptions,
                metrics.expired_subscriptions,
                metrics.pending_payments,
                metrics.organizations,
                metrics.users,
                new Intl.NumberFormat('en-MY', {
                    style: 'currency',
                    currency: 'MYR',
                }).format(metrics.revenue_minor / 100),
                new Intl.NumberFormat('en-MY', {
                    style: 'currency',
                    currency: 'MYR',
                }).format(metrics.test_receipts_minor / 100),
            ].map(String);
            expect(
                await admin.locator('.hq-stat-value').allTextContents(),
            ).toEqual(expected);
        }
        for (const mode of ['Light', 'Dark']) {
            for (const p of [sub, admin]) {
                await p
                    .getByRole('radiogroup', { name: 'Sidebar appearance' })
                    .getByRole('radio', { name: mode, exact: true })
                    .click();
                await expect(p.locator('html')).toHaveAttribute(
                    'data-theme',
                    mode.toLowerCase(),
                );
                await p.mouse.move(0, 0);
                await p.evaluate(() => document.fonts.ready);
                await p
                    .locator('.hq-stat')
                    .first()
                    .evaluate(async (card) => {
                        await Promise.all(
                            card
                                .getAnimations()
                                .filter(
                                    (animation) =>
                                        animation instanceof CSSTransition,
                                )
                                .map((animation) =>
                                    animation.finished.catch(() => {}),
                                ),
                        );
                    });
            }
            expect(await cardStyle(admin)).toEqual(await cardStyle(sub));
            expect(await accent(admin)).toEqual(await accent(sub));
            await admin.screenshot({
                path: `design/previews/platform-shared-kpi-${mode.toLowerCase()}.png`,
            });
            await sub.screenshot({
                path: `design/previews/subscriber-shared-kpi-${mode.toLowerCase()}.png`,
            });
        }
        for (const width of [1000, 390]) {
            for (const p of [sub, admin]) {
                await p.setViewportSize({ width, height: 1000 });
                await expect(p.locator('.hq-stats')).toHaveCSS(
                    'grid-template-columns',
                    await sub
                        .locator('.hq-stats')
                        .evaluate(
                            (el) => getComputedStyle(el).gridTemplateColumns,
                        ),
                );
                expect(
                    await p.evaluate(
                        () =>
                            document.documentElement.scrollWidth <= innerWidth,
                    ),
                ).toBe(true);
            }
            expect((await cardStyle(admin)).padding).toBe(
                (await cardStyle(sub)).padding,
            );
        }
        await admin.screenshot({
            path: 'design/previews/platform-shared-kpi-mobile.png',
        });
    } finally {
        await sub.close();
        await admin.close();
    }
});
