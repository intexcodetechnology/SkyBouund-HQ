import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('Super Admin settings retain Profile, Security and Appearance with synchronized Light/Dark controls', async ({
    page,
}) => {
    await login(page, '.local/e2e-platform-login.json');
    await page.goto('/settings/profile');
    const settings = page.getByRole('navigation', {
        name: 'Settings',
        exact: true,
    });
    await expect(settings.getByRole('link')).toHaveText([
        'Profile',
        'Security',
        'Appearance',
    ]);
    const picker = page.getByRole('radiogroup', {
        name: 'Sidebar appearance',
        exact: true,
    });
    await expect(page.getByRole('radiogroup')).toHaveCount(1);
    await expect(picker.getByRole('radio')).toHaveText(['Light', 'Dark']);
    await expect(
        page.getByRole('radio', { name: 'System', exact: true }),
    ).toHaveCount(0);
    const profile = await page.locator('.profile-information-card').innerText();
    for (const mode of ['Light', 'Dark'] as const) {
        const save = page.waitForResponse(
            (r) =>
                r.url().endsWith('/settings/appearance') &&
                r.request().method() === 'PATCH',
        );
        await picker.getByRole('radio', { name: mode, exact: true }).click();
        expect((await save).status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            mode.toLowerCase(),
        );
        const radios = picker.getByRole('radio');
        const first = await radios.nth(0).boundingBox();
        const second = await radios.nth(1).boundingBox();
        expect(Math.abs(first!.width - second!.width)).toBeLessThanOrEqual(1);
        expect(
            await page.locator('.profile-information-card').innerText(),
        ).toBe(profile);
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            mode.toLowerCase(),
        );
        await page.screenshot({
            path: `design/previews/sidebar-two-themes-${mode.toLowerCase()}.png`,
            fullPage: true,
        });
    }
    await page.goto('/settings/appearance');
    await expect(page).toHaveURL(/settings\/appearance$/);
    await expect(page.getByRole('radiogroup')).toHaveCount(2);
    await page
        .getByRole('button', { name: 'Collapse sidebar', exact: true })
        .click();
    await expect(picker.getByRole('radio')).toHaveCount(2);
    await picker.getByRole('radio', { name: 'Dark', exact: true }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(
        picker.getByRole('radio', { name: 'Light', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('End');
    await expect(
        picker.getByRole('radio', { name: 'Dark', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({
        path: 'design/previews/sidebar-two-themes-collapsed.png',
        fullPage: true,
    });
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(picker.getByRole('radio')).toHaveCount(2);
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page
        .getByRole('button', { name: 'Open navigation', exact: true })
        .click();
    await picker.scrollIntoViewIfNeeded();
    await expect(
        picker.getByRole('radio', { name: 'Light', exact: true }),
    ).toBeVisible();
    await expect(
        picker.getByRole('radio', { name: 'Dark', exact: true }),
    ).toBeVisible();
    const box = await picker.boundingBox();
    const logout = await page
        .getByRole('button', { name: 'Logout', exact: true })
        .boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(logout!.y);
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/sidebar-two-themes-mobile.png',
        fullPage: true,
    });
});
