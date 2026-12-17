import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('Features is a responsive full-width dedicated page and legacy pricing section links resolve inside Plans', async ({
    page,
}) => {
    test.setTimeout(90000);
    for (const width of [1920, 2560, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto('/features');
        await expect(page.locator('.features-grid article')).toHaveCount(6);
        for (const title of [
            'Smart Calling / Auto Dialing',
            'Customer Database & CRM',
            'Catalogue & Template',
            'Agent Management',
            'Reports & Analytics',
            'Headquarters & Branch Management',
        ]) {
            await expect(
                page.getByRole('heading', { name: title, exact: true }),
            ).toBeVisible();
        }
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
        expect(
            (await page
                .locator('.sky-features .public-container')
                .boundingBox())!.width,
        ).toBe(width);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: `design/previews/public-features-${width}.png`,
            fullPage: true,
        });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const hash of ['compare', 'faq']) {
        await page.goto(`/pricing#${hash}`);
        await expect(page).toHaveURL(new RegExp(`/plans#${hash}$`));
        await expect(page.locator(`#${hash}`)).toBeInViewport();
        await expect(
            page
                .getByRole('navigation', {
                    name: 'Public navigation',
                    exact: true,
                })
                .getByRole('link', { name: 'Plans', exact: true }),
        ).toHaveAttribute('aria-current', 'page');
    }
});

test('new public routes ignore a saved Light account theme and canonical plan selection preserves yearly checkout intent', async ({
    page,
}) => {
    test.setTimeout(90000);
    await login(page);
    const saved = page.waitForResponse(
        (response) =>
            response.url().endsWith('/settings/appearance') &&
            response.request().method() === 'PATCH',
    );
    await page.getByRole('radio', { name: 'Light', exact: true }).click();
    await saved;
    for (const path of ['/', '/features', '/plans']) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme-scope',
            'public',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
    }
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.goto('/plans');
    await expect(page.locator('#compare')).toContainText('Monthly price (MYR)');
    await expect(page.locator('#compare')).toContainText('Yearly price (MYR)');
    await expect(page.locator('#compare')).toContainText('Users');
    await expect(page.locator('#compare')).toContainText('Agents');
    await expect(page.locator('#compare')).toContainText('Branches');
    await page.getByRole('button', { name: 'Yearly', exact: true }).click();
    const selection = page.waitForRequest(
        (request) =>
            request.url().endsWith('/plans/select') &&
            request.method() === 'POST',
    );
    await page
        .getByRole('button', { name: 'Select plan', exact: true })
        .first()
        .click();
    expect((await selection).postDataJSON()).toMatchObject({ cycle: 'yearly' });
    await page.waitForURL('**/register');
    await expect(page.locator('.public-navbar')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
