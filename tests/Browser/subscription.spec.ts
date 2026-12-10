import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { login } from './support/login';

test('pay-first journey uses real pending states, administrator approval, PDF invoice and password-only onboarding', async ({
    page,
    browser,
}) => {
    test.setTimeout(180000);
    const email = `saas-${Date.now()}@example.test`;
    const password = 'Browser-Test!Subscription123';
    await page.goto('/');
    await expect(
        page.getByRole('heading', {
            name: /Your business\./,
        }),
    ).toBeVisible();
    await page.goto('/pricing');
    await page
        .getByRole('button', { name: 'Select plan', exact: true })
        .click();
    await page.waitForURL('**/register');
    await page.getByLabel('Full Name', { exact: true }).fill('TEST ONLY Owner');
    await page.getByLabel('Work Email', { exact: true }).fill(email);
    await page
        .getByLabel('Company Name', { exact: true })
        .fill('TEST ONLY Browser Company');
    await page.getByLabel('Password (12+', { exact: false }).fill(password);
    await page.getByLabel('Confirm Password', { exact: true }).fill(password);
    await page.getByLabel('I accept the published').check();
    await page.getByRole('button', { name: 'Register & verify email' }).click();
    await page.waitForURL('**/email/verify');
    const url = execFileSync(
        'php',
        ['scripts/browser-verification-link.php', email],
        { encoding: 'utf8' },
    ).trim();
    await page.goto(url);
    await page.waitForURL('**/billing/checkout');
    await page
        .getByLabel('Company registration number', { exact: true })
        .fill('TEST-REG');
    await page
        .getByLabel('Billing address', { exact: true })
        .fill('TEST ONLY billing address');
    await page
        .getByRole('button', { name: 'Create pending payment order' })
        .click();
    await page.waitForURL('**/billing/orders/*');
    const orderUrl = page.url();
    await expect(
        page.getByRole('heading', { name: 'Awaiting verified manual payment' }),
    ).toBeVisible();
    await page
        .getByLabel('Bank transfer / payment reference')
        .fill('TEST-REFERENCE-' + Date.now());
    await page
        .getByRole('button', { name: 'Submit payment reference' })
        .click();
    await expect(
        page.getByText('Your submission is awaiting administrator review.', {
            exact: false,
        }),
    ).toBeVisible();
    await page.goto('/dashboard');
    await expect(page).not.toHaveURL(/\/dashboard$/);

    const adminContext = await browser.newContext({
        baseURL: new URL(orderUrl).origin,
    });
    const admin = await adminContext.newPage();
    await login(admin, '.local/e2e-platform-login.json');
    await admin.goto('/platform/payments');
    if (admin.url().includes('confirm-password')) {
        const credentials = JSON.parse(
            readFileSync('.local/e2e-platform-login.json', 'utf8'),
        );
        await admin
            .getByLabel('Password', { exact: true })
            .fill(credentials.password);
        await admin
            .getByRole('button', { name: 'Confirm password', exact: true })
            .click();
    }
    await admin
        .getByLabel('Decision after independent verification')
        .selectOption('paid');
    await admin.getByLabel('Verified amount (MYR cents)').fill('10000');
    await admin
        .getByLabel('Verified bank settlement reference (unique)')
        .fill('TEST-SETTLEMENT-' + Date.now());
    await admin
        .getByLabel('Verification / rejection evidence note')
        .fill('TEST ONLY independently verified fixture payment');
    await admin
        .getByRole('button', { name: 'Record payment decision' })
        .click();
    await expect(
        admin.getByRole('heading', { name: 'paid · RM 100.00', exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await adminContext.close();
    await page.goto(orderUrl);
    await expect(
        page.getByRole('link', { name: 'Continue to workspace' }),
    ).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: /^Download TEST-/ }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
    await page.getByRole('link', { name: 'Continue to workspace' }).click();
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/billing');
    for (const [width, mode] of [
        [1440, 'Dark'],
        [390, 'Light'],
    ] as const) {
        await page.setViewportSize({ width, height: 1000 });
        await page
            .getByRole('radiogroup', { name: 'Billing appearance' })
            .getByRole('radio', { name: mode, exact: true })
            .click();
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: `design/previews/subscription-billing-${width}.png`,
            fullPage: true,
        });
    }
});
