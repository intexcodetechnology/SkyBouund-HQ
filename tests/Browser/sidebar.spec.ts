import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('sidebar themes sync with settings, persist, and ignore OS preferences while collapsed', async ({
    page,
}) => {
    await login(page);
    const themes = page.getByRole('radiogroup', {
        name: 'Sidebar appearance',
        exact: true,
    });
    await themes.getByRole('radio', { name: 'Light', exact: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.reload();
    await expect(
        themes.getByRole('radio', { name: 'Light', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.goto('/settings/profile');
    await expect(
        page
            .getByRole('radiogroup', {
                name: 'Sidebar appearance',
                exact: true,
            })
            .getByRole('radio', { name: 'Light', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    await themes.getByRole('radio', { name: 'Dark', exact: true }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/dark/);
});

test('sidebar profile opens settings and footer logout terminates the session', async ({
    page,
}) => {
    await login(page);
    await expect(page.locator('.hq-header .hq-profile')).toHaveCount(0);
    await expect(
        page.getByRole('combobox', { name: 'Active branch' }),
    ).toHaveCount(0);
    await page
        .getByRole('link', { name: 'Account settings', exact: true })
        .click();
    await page.waitForURL('**/settings/profile');
    await page.screenshot({
        path: 'design/previews/sidebar-reference-expanded.png',
        fullPage: true,
    });
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    await expect(page.locator('.hq-topbar-profile')).toHaveCount(0);
    await expect(page.locator('.settings-user-card .settings-avatar')).toBeVisible();
    await expect(page.locator('.hq-sidebar-profile')).toBeHidden();
    await page.screenshot({
        path: 'design/previews/sidebar-reference-collapsed.png',
        fullPage: true,
    });
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL(/\/$/);
    await page.goto('/dashboard');
    await page.waitForURL('**/login');
});

test('sidebar toggle persists, adjusts content and keeps navigation and tooltips working', async ({
    page,
}, info) => {
    await login(page);
    const sidebar = page.locator('#workspace-sidebar');
    const main = page.locator('.hq-main');
    await expect(sidebar).toHaveCSS('width', '290px');
    await expect(main).toHaveCSS('margin-left', '290px');
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    await expect(sidebar).toHaveCSS('width', '70px');
    await expect(main).toHaveCSS('margin-left', '70px');
    await expect(page.locator('.hq-logo')).toBeVisible();
    await expect(page.locator('.hq-brand strong')).toBeHidden();
    expect(
        await page.evaluate(() =>
            localStorage.getItem(
                'skybound.sidebar.collapsed.user.' +
                    document.documentElement.dataset.sidebarUser + '.role.' + document.documentElement.dataset.sidebarRole,
            ),
        ),
    ).toBe('true');
    const customers = page.getByRole('link', {
        name: 'Agent Management',
        exact: true,
    });
    await customers.hover();
    await expect(page.getByRole('tooltip')).toHaveText('Agent Management');
    await customers.click();
    await expect(
        page
            .getByRole('heading', { name: 'Agent Management', exact: true })
            .first(),
    ).toBeVisible();
    await expect(customers).toHaveAttribute('aria-current', 'page');
    await page.reload();
    await expect(sidebar).toHaveCSS('width', '70px');
    await page.screenshot({
        path: info.outputPath('sidebar-collapsed.png'),
        fullPage: true,
        animations: 'disabled',
    });
    await page
        .getByRole('button', { name: 'Expand sidebar', exact: true })
        .click();
    await expect(sidebar).toHaveCSS('width', '290px');
    await expect(main).toHaveCSS('margin-left', '290px');
    await expect(page.locator('.hq-brand strong')).toBeVisible();
    await page.reload();
    await expect(sidebar).toHaveCSS('width', '290px');
    await expect(
        page.locator('.hq-sidebar').getByRole('radiogroup'),
    ).toHaveCount(1);
    await page.screenshot({
        path: info.outputPath('sidebar-expanded.png'),
        fullPage: true,
        animations: 'disabled',
    });
});

test('tablet and mobile remain responsive without resetting desktop or theme preferences', async ({
    page,
}, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    const sidebar = page.locator('#workspace-sidebar');
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
    await expect(sidebar).toHaveCSS('width', '70px');
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(sidebar).not.toBeInViewport();
    await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
    await expect(sidebar).toHaveCSS('width', '290px');
    await page.getByRole('button', { name: 'Close sidebar', exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(sidebar).toHaveCSS('width', '70px');
    await page.goto('/settings/profile');
    await page
        .getByRole('radiogroup', { name: 'Sidebar appearance', exact: true })
        .getByRole('radio', { name: 'Dark', exact: true })
        .click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sidebar).not.toBeInViewport();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(sidebar).toBeInViewport();
    await expect(sidebar).toHaveCSS('width', '290px');
    await expect(page.locator('.hq-brand strong')).toBeVisible();
    await expect(sidebar.getByRole('radiogroup')).toHaveCount(1);
    await page.screenshot({
        path: info.outputPath('sidebar-mobile.png'),
        fullPage: true,
        animations: 'disabled',
    });
    await page
        .getByRole('button', { name: 'Close sidebar', exact: true })
        .click();
    await expect(sidebar).not.toBeInViewport();
    await page
        .getByRole('link', { name: 'Account settings', exact: true })
        .click();
    await page.waitForURL('**/settings/profile');
    await expect(sidebar).not.toBeInViewport();
    await page.getByRole('link', { name: 'Profile', exact: true }).click();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(
        page.getByRole('radiogroup', {
            name: 'Sidebar appearance',
            exact: true,
        }),
    ).toHaveCount(1);
    await expect(
        page
            .getByRole('radiogroup', {
                name: 'Sidebar appearance',
                exact: true,
            })
            .getByRole('radio', { name: 'Dark', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(
        await page.evaluate(() =>
            localStorage.getItem(
                'skybound.sidebar.collapsed.user.' +
                    document.documentElement.dataset.sidebarUser + '.role.' + document.documentElement.dataset.sidebarRole,
            ),
        ),
    ).toBe('true');
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(sidebar).toHaveCSS('width', '70px');
    await expect(page.locator('html')).toHaveClass(/dark/);
});
