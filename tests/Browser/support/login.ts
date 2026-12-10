import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
export async function login(page: Page, credentialsFile?: string) {
    const credentials = JSON.parse(
        readFileSync(
            credentialsFile ||
                process.env.E2E_CREDENTIALS_FILE ||
                '.local/e2e-login.json',
            'utf8',
        ),
    ) as { email: string; password: string; secret: string; portal?: string };
    await page.goto('/login');
    await page.locator('#email').fill(credentials.email);
    await page.locator('#password').fill(credentials.password);
    await page
        .getByRole('button', { name: 'Sign in to Workspace', exact: true })
        .click();
    if (credentials.portal === 'platform') {
        await page.waitForURL(/\/(platform|super-admin)$|confirm-password/);
        if (page.url().includes('confirm-password')) {
            await page
                .getByLabel('Password', { exact: true })
                .fill(credentials.password);
            await page
                .getByRole('button', { name: 'Confirm password', exact: true })
                .click();
        }
        await page.waitForURL(/\/(platform|super-admin)$/);
    } else await page.waitForURL('**/dashboard');
}
