import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const accounts = JSON.parse(
    readFileSync('.local/subscriber-browser-credentials.json', 'utf8'),
) as Record<'active' | 'pending', { email: string; password: string }>;
async function signIn(page: Page, account: 'active' | 'pending') {
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await page.locator('#email').fill(accounts[account].email);
    await page.locator('#password').fill(accounts[account].password);
    await page.locator('[data-test=login-button]').click();
    await page.waitForURL(account === 'active' ? '**/dashboard' : '**/billing');
}
async function choose(page: Page, name: 'Light' | 'Dark' | 'System') {
    const saving = page.waitForResponse(
        (r) =>
            r.url().endsWith('/settings/appearance') &&
            r.request().method() === 'PATCH',
    );
    await page.getByRole('radio', { name, exact: true }).first().click();
    expect((await saving).status()).toBe(200);
}
async function logout(page: Page) {
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
}

test('public pages remain dark for light-preferring logged-in users and restore their account theme on return', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await signIn(page, 'active');
    await choose(page, 'Light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    // Exercise an Inertia transition as well as full document loads.
    await page.goto('/billing');
    await page.getByRole('link', { name: 'SkyBound HQ home' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await page.screenshot({
        path: 'design/previews/public-fixed-dark-logged-in.png',
        fullPage: true,
    });
    for (const path of ['/pricing', '/legal/terms', '/legal/privacy']) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
    }
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.goto('/billing/checkout');
    await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        page.url().endsWith('/pricing') ? 'dark' : 'light',
    );
    await page.goto('/billing');
    await expect(
        page.getByRole('radiogroup', { name: 'Billing appearance' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await logout(page);
    await signIn(page, 'active');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await logout(page);
    expect(errors).toEqual([]);
});

test('two accounts retain independent settings, new accounts default dark and System stays within authenticated pages', async ({
    page,
}) => {
    await signIn(page, 'active');
    await choose(page, 'Light');
    await logout(page);
    await signIn(page, 'pending');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await choose(page, 'System');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.goto('/pricing');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.goto('/billing');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await choose(page, 'Dark');
    await logout(page);
    await signIn(page, 'active');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await choose(page, 'Dark');
    await logout(page);
});

test('first public paint ignores old browser settings even without JavaScript bundles', async ({
    page,
}) => {
    await page.addInitScript(() => {
        localStorage.setItem('appearance', 'light');
        localStorage.setItem('skybound.appearance.user.1', 'light');
    });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.route('**/*.js', (r) => r.abort());
    for (const path of [
        '/',
        '/login',
        '/super-admin/login',
        '/forgot-password',
    ]) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('html')).toHaveClass(/dark/);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme-scope',
            'public',
        );
    }
});

test('failed saves roll back cleanly and rapid changes finish before logout', async ({
    page,
}) => {
    await signIn(page, 'active');
    await page.route('**/settings/appearance', (route) =>
        route.request().method() === 'PATCH'
            ? route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: '{}',
              })
            : route.continue(),
    );
    await page.getByRole('radio', { name: 'Light', exact: true }).click();
    await expect(
        page.getByText('Your appearance could not be saved. Please try again.'),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.unroute('**/settings/appearance');
    await page.getByRole('radio', { name: 'Light', exact: true }).click();
    await page.getByRole('radio', { name: 'System', exact: true }).click();
    await page.getByRole('radio', { name: 'Dark', exact: true }).click();
    await logout(page);
    await signIn(page, 'active');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('authenticated System preference resolves before bundles load while public first paint stays dark', async ({
    page,
}) => {
    await signIn(page, 'active');
    await choose(page, 'System');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.route('**/*.js', (r) => r.abort());
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveAttribute(
        'data-theme-scope',
        'authenticated',
    );
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.unroute('**/*.js');
    await page.goto('/dashboard');
    await choose(page, 'Dark');
    await logout(page);
});
