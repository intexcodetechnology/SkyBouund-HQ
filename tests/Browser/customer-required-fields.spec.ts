import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('Add Customer shows required fields, validates international phones and saves optional date-only details in both themes', async ({
    page,
}) => {
    test.setTimeout(90000);
    await login(page);
    await page.goto('/customers');
    for (const theme of ['Light', 'Dark']) {
        await page.getByRole('radio', { name: theme, exact: true }).click();
        await page
            .getByRole('button', { name: 'Add Customer', exact: true })
            .click();
        const dialog = page.getByRole('dialog');
        await expect(
            dialog.locator('input[required], select[required]'),
        ).toHaveCount(4);
        await expect(dialog.locator('label .text-destructive')).toHaveCount(4);
        await expect(dialog.locator('#lifecycle_status')).toHaveValue(
            'pending',
        );
        await expect(dialog.locator('#action_status')).toHaveValue('new');
        const name = `Optional fields ${theme} ${Date.now()}`;
        await dialog.locator('#display_name').fill(name);
        await dialog.locator('#phone').fill('0123456789');
        expect(
            await dialog
                .locator('#phone')
                .evaluate((input: HTMLInputElement) => input.checkValidity()),
        ).toBe(false);
        await dialog
            .getByRole('button', { name: 'Save Customer', exact: true })
            .click();
        await expect(dialog).toBeVisible();
        await dialog.locator('#phone').fill('+60123456789');
        await dialog.locator('#expires_on').fill('2027-01-01');
        await expect(dialog.locator('#do_not_call')).not.toBeChecked();
        await expect(
            dialog.getByText(/does not establish consent/),
        ).toBeVisible();
        await page.screenshot({
            path: `design/previews/customer-required-${theme.toLowerCase()}.png`,
        });
        await dialog
            .getByRole('button', { name: 'Save Customer', exact: true })
            .click();
        await expect(dialog).not.toBeVisible();
        await expect(
            page.getByRole('row').filter({ hasText: name }),
        ).toBeVisible();
        await expect(
            page
                .getByRole('row')
                .filter({ hasText: name })
                .getByRole('cell')
                .nth(2),
        ).toHaveText('+60123456789');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page
        .getByRole('button', { name: 'Add Customer', exact: true })
        .click();
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/customer-required-mobile.png',
    });
});

test('customer CSV import displays safe row errors and imports with Pending and New defaults', async ({
    page,
}) => {
    await login(page);
    await page.goto('/customers');
    await page
        .getByRole('button', { name: 'Import Customers', exact: true })
        .click();
    const dialog = page.getByRole('dialog');
    const phone = '+601' + Date.now().toString().slice(-8);
    await dialog.locator('input[type="file"]').setInputFiles({
        name: 'invalid.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
            `Customer Name,Phone Number,IC Number\nValid row,${phone},\nInvalid row,0199988877,PRIVATE-INVALID-IC\n`,
        ),
    });
    await dialog
        .getByRole('button', { name: 'Preview import', exact: true })
        .click();
    await expect(
        dialog.getByRole('region', { name: 'Customer import preview' }),
    ).toContainText('Use international format');
    await expect(dialog).not.toContainText('PRIVATE-INVALID-IC');
    await dialog
        .getByRole('button', { name: 'Cancel import', exact: true })
        .click();
    await expect(dialog).not.toBeVisible();
    await page
        .getByRole('button', { name: 'Import Customers', exact: true })
        .click();
    const name = `CSV defaults ${Date.now()}`;
    await dialog.locator('input[type="file"]').setInputFiles({
        name: 'valid.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(`Customer Name,Phone Number\n${name},${phone}\n`),
    });
    await dialog
        .getByRole('button', { name: 'Preview import', exact: true })
        .click();
    await dialog
        .getByRole('button', { name: 'Confirm import', exact: true })
        .click();
    await expect(
        dialog.getByRole('heading', { name: 'Import complete' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toContainText('Pending');
    await expect(row).toContainText('New');
    await expect(row.getByRole('cell').nth(2)).toHaveText(phone);
});
