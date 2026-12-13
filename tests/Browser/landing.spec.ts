import { test, expect } from '@playwright/test';

test('reference landing page is responsive and routes visitors through the existing portals and pricing', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Auto-dial your customer list.Close more sales.',
    );
    await expect(
        page.locator('.public-navbar').getByRole('img', { name: 'SkyBound HQ', exact: true }),
    ).toBeVisible();
    await expect(
        page.getByText('Illustrative auto-dialer preview — sample data'),
    ).toBeVisible();
    await page.screenshot({
        path: 'design/previews/landing-reference-desktop.png',
        fullPage: true,
    });
    await page
        .getByRole('link', { name: 'Log in', exact: true })
        .first()
        .click();
    await expect(page.locator('#access')).toBeInViewport();
    for (const name of ['Continue as Subscriber', 'Continue as Super Admin']) {
        await page.getByRole('link', { name }).click();
        await page.waitForURL('**/login');
        await expect(
            page.getByRole('button', {
                name: /Sign in to (Workspace|Admin Portal)/,
            }),
        ).toBeVisible();
        await page.goto('/');
    }
    await page
        .getByRole('link', { name: 'Start auto-dialing' })
        .first()
        .click();
    await page.waitForURL('**/plans');
    await page.goto('/');
    await expect(
        page.getByRole('link', { name: 'Terms & Conditions', exact: true }),
    ).toHaveAttribute('href', '/legal/terms');
    await expect(
        page.getByRole('link', { name: 'Privacy Policy', exact: true }),
    ).toHaveAttribute('href', '/legal/privacy');
    for (const [width, height] of [
        [820, 1180],
        [390, 844],
        [320, 800],
    ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await expect(
            page.getByRole('button', { name: 'Open navigation', exact: true }),
        ).toBeVisible();
        await page.screenshot({
            path: `design/previews/landing-reference-${width}.png`,
            fullPage: true,
        });
    }
    expect(errors).toEqual([]);
});
