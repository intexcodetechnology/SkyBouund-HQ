import { test, expect } from '@playwright/test';
import { login } from './support/login';
import { readFileSync } from 'node:fs';

test('profile uses authenticated data and preserves editing and settings across screen sizes', async ({
    page,
}) => {
    await login(page);
    await page
        .getByRole('link', { name: 'Account settings', exact: true })
        .click();
    await page.waitForURL('**/settings/profile');
    const card = page.locator('.settings-user-card');
    const name = await card.locator('strong').innerText();
    const email = await card.locator(':scope > div > span').innerText();
    await expect(page.locator('.profile-information-card')).toContainText(name);
    await expect(page.locator('.profile-information-card')).toContainText(
        email,
    );
    await expect(
        page.locator('.profile-information-card dd').nth(2),
    ).toHaveText('—');
    await expect(
        page.locator('.profile-information-card dd').nth(3),
    ).toHaveText('—');
    await expect(
        page
            .getByRole('navigation', { name: 'Settings', exact: true })
            .getByRole('link', { name: 'Profile', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Edit Profile' }).click();
    await expect(page.getByLabel('Full Name', { exact: true })).toHaveValue(name);
    await expect(page.getByLabel('Job Title', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(page.locator('dl.profile-information-card')).toContainText(name);
    await expect(page.getByLabel('Full Name', { exact: true })).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Delete Account' }),
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
        path: 'design/previews/profile-settings-desktop.png',
        fullPage: true,
    });
    const navigation = page.getByRole('navigation', {
        name: 'Settings',
        exact: true,
    });
    await navigation.getByRole('link', { name: 'Security' }).click();
    await page.waitForURL(/settings\/security|confirm-password/);
    if (page.url().includes('confirm-password')) {
        const credentials = JSON.parse(
            readFileSync(
                process.env.E2E_CREDENTIALS_FILE || '.local/e2e-login.json',
                'utf8',
            ),
        );
        await page
            .getByLabel('Password', { exact: true })
            .fill(credentials.password);
        await page
            .getByRole('button', { name: 'Confirm Password', exact: true })
            .click();
    }
    await expect(page.getByLabel('Current password')).toBeVisible();
    await expect(
        navigation.getByRole('link', { name: 'Appearance' }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('radiogroup', {
            name: 'Sidebar appearance',
            exact: true,
        }),
    ).toBeVisible();
    await navigation
        .getByRole('link', { name: 'Profile', exact: true })
        .click();
    for (const width of [820, 390]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await expect(page.locator('.profile-information-card')).toBeVisible();
        await page.screenshot({
            path: `design/previews/profile-settings-${width}.png`,
            fullPage: true,
        });
    }
});
