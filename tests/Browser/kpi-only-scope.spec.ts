import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
async function login(p: Page, admin = false) {
    const c = JSON.parse(
        readFileSync(
            admin
                ? process.env.E2E_ADMIN_CREDENTIALS_FILE ||
                      '.local/e2e-platform-login.json'
                : process.env.E2E_CREDENTIALS_FILE || '.local/e2e-login.json',
            'utf8',
        ),
    );
    await p.goto(admin ? '/super-admin/login' : '/login');
    await p.locator('#email').fill(c.email);
    await p.locator('#password').fill(c.password);
    await p
        .getByRole('button', {
            name: admin ? /Sign in/ : 'Sign in to Workspace',
            exact: !admin,
        })
        .click();
    await p.waitForURL(admin ? /\/(platform|super-admin)$/ : /\/dashboard$/);
}
test('KPI styling is isolated from billing, profile, settings, security and admin content cards', async ({
    page,
}) => {
    test.setTimeout(90000);
    await login(page);
    for (const mode of ['Light', 'Dark']) {
        await page
            .getByRole('radiogroup', { name: 'Sidebar appearance' })
            .getByRole('radio', { name: mode, exact: true })
            .click();
        await page.goto('/dashboard');
        await expect(page.locator('[data-kpi-card]')).toHaveCount(4);
        await expect(page.locator('.hq-banner')).not.toHaveAttribute(
            'data-kpi-card',
        );
        for (const [path, selector, radius] of [
            ['/billing', '.subscriber-billing-section', '16px'],
            ['/settings/profile', '.profile-information-card', '12px'],
            ['/settings/appearance', '.settings-appearance-card', '16px'],
            ['/system-settings', '.workspace-settings-card', '16px'],
        ]) {
            await page.goto(path);
            await expect(page.locator('[data-kpi-card]')).toHaveCount(0);
            await expect(page.locator(selector).first()).toHaveCSS(
                'border-radius',
                radius,
            );
            await expect(page.locator(selector).first()).toHaveCSS(
                'background-image',
                'none',
            );
            await expect(page.locator('.skybound-card')).toHaveCount(0);
        }
    }
    await page.goto('/settings/profile');
    await page.locator('.settings-edit-card>summary').click();
    await expect(page.locator('.settings-edit-card')).toHaveAttribute(
        'open',
        '',
    );
    await page.goto('/billing');
    await page
        .getByRole('button', { name: 'Manage Plan', exact: true })
        .click();
    await expect(page.locator('.subscriber-billing-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await login(page, true);
    await page.goto('/platform/configuration');
    await expect(page.locator('[data-kpi-card]')).toHaveCount(0);
    await expect(page.locator('.workspace-settings-card').first()).toHaveCSS(
        'border-radius',
        '16px',
    );
    await expect(page.locator('.workspace-settings-card').first()).toHaveCSS(
        'background-image',
        'none',
    );
});
test('KPI hover lift and reduced motion apply only to metric cards', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await login(page);
    await page.goto('/dashboard');
    const kpi = page.locator('[data-kpi-card]').first();
    await kpi.hover();
    await expect(kpi).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -2)');
    await expect
        .poll(() =>
            kpi.evaluate((el) =>
                parseFloat(getComputedStyle(el, '::before').width),
            ),
        )
        .toBeGreaterThan(100);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(kpi).toHaveCSS('transform', 'none');
    await expect(kpi).toHaveCSS('transition-duration', '0s');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/billing');
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
});
