import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login } from './support/login';

function workbook(format: 'xlsx' | 'xls', rows: string[][]) {
    const helper =
        format === 'xlsx' ? 'CustomerWorkbook' : 'LegacyCustomerWorkbook';
    return execFileSync('php', [
        '-r',
        `require 'vendor/autoload.php'; echo Tests\\Support\\${helper}::make(json_decode($argv[1], true));`,
        JSON.stringify(rows),
    ]);
}
const count = (
    dialog: ReturnType<import('@playwright/test').Page['getByRole']>,
    label: string,
) =>
    dialog
        .locator('.customer-import-counts > div')
        .filter({ hasText: label })
        .locator('strong');

test('real xlsx and xls files preview valid invalid and duplicate rows, confirm and refresh the table in both themes', async ({
    page,
}) => {
    test.setTimeout(120000);
    await login(page);
    await page.goto('/customers');
    for (const [format, theme] of [
        ['xlsx', 'Light'],
        ['xls', 'Dark'],
    ] as const) {
        await page.getByRole('radio', { name: theme, exact: true }).click();
        const stamp = Date.now().toString();
        const name = `Excel ${format} ${stamp}`;
        const phone = '+601' + stamp.slice(-8);
        const ic = '0' + stamp.slice(-11);
        const rows = [
            [
                'Name',
                'Phone Number',
                'IC Number',
                'HP Code',
                'Customer Address',
            ],
            [name, phone, ic, '000045', 'Import test address'],
            ['Invalid row', '', '', '', ''],
            ['Repeated row', phone, '', '', ''],
        ];
        await page
            .getByRole('button', { name: 'Import Customers', exact: true })
            .click();
        const dialog = page.getByRole('dialog');
        if (format === 'xlsx') {
            const download = page.waitForEvent('download');
            await dialog
                .getByRole('link', {
                    name: 'Download Excel Template',
                    exact: true,
                })
                .click();
            expect((await download).suggestedFilename()).toBe(
                'skybound-customer-import-template.xlsx',
            );
        }
        await dialog.locator('input[type="file"]').setInputFiles({
            name: `customers.${format}`,
            mimeType:
                format === 'xlsx'
                    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    : 'application/vnd.ms-excel',
            buffer: workbook(format, rows),
        });
        await dialog
            .getByRole('button', { name: 'Preview import', exact: true })
            .click();
        // Review rows has no summary cards: count the row status badges instead.
        await expect(dialog.locator('.customer-import-counts')).toHaveCount(0);
        await expect(dialog.locator('.hq-import-status-valid')).toHaveCount(1);
        await expect(dialog.locator('.hq-import-status-invalid')).toHaveCount(
            1,
        );
        await expect(dialog.locator('.hq-import-status-duplicate')).toHaveCount(
            1,
        );
        await expect(dialog).toContainText('••••••••' + ic.slice(-4));
        await expect(dialog).not.toContainText(ic);
        await expect(
            page.locator('[aria-label="Customer database table"] tbody'),
        ).not.toContainText(name);
        await page.screenshot({
            path: `design/previews/customer-excel-preview-${format}-${theme.toLowerCase()}.png`,
        });
        await expect(
            dialog.getByRole('link', { name: /Download error report/ }),
        ).toHaveCount(0);
        await dialog
            .getByRole('button', { name: 'Confirm import', exact: true })
            .click();
        await expect(
            dialog.getByRole('heading', {
                name: 'Import complete',
                exact: true,
            }),
        ).toBeVisible();
        await expect(count(dialog, 'imported')).toHaveText('1');
        await expect(count(dialog, 'skipped')).toHaveText('1');
        await expect(count(dialog, 'failed')).toHaveText('1');
        for (const format of ['pdf', 'xlsx', 'csv']) {
            const reportDownload = page.waitForEvent('download');
            await dialog
                .getByRole('link', {
                    name: `Download error report as ${format === 'xlsx' ? 'Excel' : format.toUpperCase()}`,
                    exact: true,
                })
                .click();
            expect((await reportDownload).suggestedFilename()).toBe(
                `customer-import-errors.${format}`,
            );
        }
        await dialog.getByRole('button', { name: 'Done', exact: true }).click();
        const row = page.getByRole('row').filter({ hasText: name });
        await expect(row).toBeVisible();
        await expect(row.getByRole('cell').nth(0)).toHaveText('000045');
        await expect(row.getByRole('cell').nth(2)).toHaveText(phone);
        await expect(row).toContainText('Pending');
        await expect(row).toContainText('New');
        await expect(row).toContainText('••••••••' + ic.slice(-4));
    }
});

test('an existing customer is updated only after explicitly selecting the duplicate update action', async ({
    page,
}) => {
    await login(page);
    await page.goto('/customers');
    const stamp = Date.now().toString();
    const phone = '+601' + stamp.slice(-8);
    const original = `Existing ${stamp}`;
    const renamed = `Approved update ${stamp}`;
    await page
        .getByRole('button', { name: 'Add Customer', exact: true })
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#display_name').fill(original);
    await dialog.locator('#phone').fill(phone);
    await dialog.locator('#do_not_call').check();
    await dialog
        .getByRole('button', { name: 'Save Customer', exact: true })
        .click();
    await expect(dialog).not.toBeVisible();
    await page
        .getByRole('button', { name: 'Import Customers', exact: true })
        .click();
    await dialog.locator('input[type="file"]').setInputFiles({
        name: 'update.xlsx',
        mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: workbook('xlsx', [
            ['Customer Name', 'Phone Number'],
            [renamed, phone],
        ]),
    });
    await dialog
        .getByRole('button', { name: 'Preview import', exact: true })
        .click();
    const action = dialog.getByLabel('Duplicate action for row 2', {
        exact: true,
    });
    await expect(action).toHaveValue('skip');
    await action.selectOption('update');
    await expect(
        dialog.getByText(/You selected 1 existing customer/),
    ).toBeVisible();
    await dialog
        .getByRole('button', { name: 'Confirm import', exact: true })
        .click();
    await expect(count(dialog, 'updated')).toHaveText('1');
    await expect(count(dialog, 'imported')).toHaveText('0');
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: renamed });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Do Not Call');
    await page.setViewportSize({ width: 390, height: 844 });
    await page
        .getByRole('button', { name: 'Import Customers', exact: true })
        .click();
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.screenshot({
        path: 'design/previews/customer-excel-import-mobile.png',
    });
});
