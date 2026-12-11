import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('phone column updates after editing, supports formatted search and scrolls on mobile', async ({
    page,
}) => {
    await login(page);
    await page.goto('/customers');
    const name = `Phone column ${Date.now()}`;
    await page
        .getByRole('button', { name: 'Add Customer', exact: true })
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#display_name').fill(name);
    await dialog.locator('#phone').fill('+60176767676');
    await dialog
        .getByRole('button', { name: 'Save Customer', exact: true })
        .click();
    await expect(dialog).not.toBeVisible();
    await expect(
        page
            .getByRole('row')
            .filter({ hasText: name })
            .getByRole('cell')
            .nth(2),
    ).toHaveText('+60176767676');
    await page
        .getByRole('button', { name: `Edit ${name}`, exact: true })
        .click();
    await dialog.locator('#phone').fill('+60170001122');
    await dialog
        .getByRole('button', { name: 'Save Customer', exact: true })
        .click();
    await expect(dialog).not.toBeVisible();
    await page
        .getByRole('textbox', { name: 'Search customers', exact: true })
        .fill('+60 (17) 000-1122');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.waitForURL(
        (url) => url.searchParams.get('search') === '+60 (17) 000-1122',
    );
    await expect
        .poll(async () => {
            const phones = await page
                .locator('.hq-table tbody tr td:nth-child(3)')
                .allTextContents();
            return (
                phones.length > 0 &&
                phones.every((phone) => phone.trim() === '+60170001122')
            );
        })
        .toBe(true);
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row.getByRole('cell').nth(2)).toHaveText('+60170001122');
    await expect(page.locator('.hq-table th')).toHaveText([
        'HP Code',
        'Customer',
        'Phone Number',
        'IC Number',
        'Existing Product',
        'Address',
        'Lifecycle',
        'Installation',
        'Lead Outcome',
        'Actions',
    ]);
    for (const theme of ['Light', 'Dark']) {
        await page.getByRole('radio', { name: theme, exact: true }).click();
        await expect(row.getByRole('cell').nth(2)).toHaveCSS(
            'white-space',
            'nowrap',
        );
        await page.screenshot({
            path: `design/previews/customer-phone-${theme.toLowerCase()}.png`,
        });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const tableRegion = page.getByRole('region', {
        name: 'Customer database table',
    });
    await expect(tableRegion).toHaveCSS('overflow-x', 'auto');
    expect(
        await tableRegion.evaluate(
            (element) => element.scrollWidth > element.clientWidth,
        ),
    ).toBe(true);
    await tableRegion.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
    });
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/customer-phone-mobile.png',
    });
});
