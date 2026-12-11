import { test, expect, type Page } from '@playwright/test';
import { login } from './support/login';

async function dark(page: Page, value: boolean) {
    await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        value ? 'dark' : 'light',
    );
}
test('sidebar is the only Light/Dark picker and profile settings keep Billing, Profile and Security', async ({
    page,
}) => {
    await login(page);
    await page.goto('/settings/profile');
    const themes = page.getByRole('radiogroup', {
        name: 'Sidebar appearance',
        exact: true,
    });
    await expect(themes.getByRole('radio')).toHaveText(['Light', 'Dark']);
    await expect(
        page.getByRole('radio', { name: 'System', exact: true }),
    ).toHaveCount(0);
    await expect(
        page
            .getByRole('navigation', { name: 'Settings', exact: true })
            .getByRole('link'),
    ).toHaveText(['Billing', 'Profile', 'Security']);
    const save = page.waitForResponse(
        (r) =>
            r.url().endsWith('/settings/appearance') &&
            r.request().method() === 'PATCH',
    );
    await themes.getByRole('radio', { name: 'Light', exact: true }).click();
    expect((await save).status()).toBe(200);
    await dark(page, false);
    await page.reload();
    await dark(page, false);
    await page.goto('/settings/appearance');
    await expect(page).toHaveURL(/settings\/profile$/);
    await expect(page.getByRole('radiogroup')).toHaveCount(1);
    await page.emulateMedia({ colorScheme: 'dark' });
    await dark(page, false);
    await themes.getByRole('radio', { name: 'Dark', exact: true }).click();
    await dark(page, true);
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await dark(page, true);
});

test('guest first paint retains saved theme and sidebar state without exposing controls', async ({
    page,
    context,
}) => {
    await context.addCookies([
        {
            name: 'appearance',
            value: 'light',
            url: process.env.E2E_BASE_URL || 'http://127.0.0.1:8001',
        },
    ]);
    await page.addInitScript(() => {
        localStorage.setItem('appearance', 'dark');
        localStorage.setItem(
            'skybound.sidebar.collapsed.user.' +
                document.documentElement.dataset.sidebarUser,
            'true',
        );
    });
    await page.route('**/*.js', (route) => route.abort());
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await dark(page, true);
    await expect(page.locator('html')).toHaveAttribute(
        'data-sidebar-collapsed',
        'true',
    );
});

test('blocked storage does not prevent login rendering', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
        Storage.prototype.getItem = () => {
            throw new Error('Blocked storage');
        };
        Storage.prototype.setItem = () => {
            throw new Error('Blocked storage');
        };
    });
    await page.goto('/login');
    await expect(
        page.getByRole('heading', { name: 'Sign in to your account' }),
    ).toBeVisible();
    await expect(
        page.getByRole('radiogroup', { name: 'Appearance', exact: true }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
});
