import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('both portals load the self-hosted workspace font across navigation, settings, forms and tables', async ({
    page,
}) => {
    test.setTimeout(120000);
    const fontErrors: string[] = [];
    page.on('requestfailed', (request) => {
        if (request.url().includes('/fonts/')) fontErrors.push(request.url());
    });
    for (const portal of ['subscriber', 'admin']) {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await login(
            page,
            portal === 'admin' ? '.local/e2e-platform-login.json' : undefined,
        );
        const paths =
            portal === 'admin'
                ? [
                      '/platform',
                      '/platform/subscribers',
                      '/platform/plans',
                      '/platform/payments',
                      '/settings/profile',
                      '/settings/security',
                  ]
                : [
                      '/dashboard',
                      '/customers',
                      '/tasks',
                      '/agents',
                      '/reports',
                      '/settings/profile',
                      '/settings/security',
                      '/billing',
                  ];
        for (const path of paths) {
            await page.goto(path);
            await expect(page.locator('.hq-shell')).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            expect(
                await page.evaluate(() => {
                    const faces = Array.from(document.fonts);
                    return (
                        faces.some(
                            (face) =>
                                face.family
                                    .replaceAll('"', '')
                                    .replaceAll("'", '') ===
                                    'Manrope Variable' &&
                                face.status === 'loaded',
                        ) &&
                        document.fonts.check("400 14px 'Manrope Variable'") &&
                        document.fonts.check("700 24px 'Manrope Variable'")
                    );
                }),
            ).toBe(true);
            const mismatches = await page
                .locator(
                    '.hq-shell, .hq-shell :is(h1,h2,h3,a,button,input,select,textarea,label,th,td), [role="dialog"], [role="tooltip"], [data-sonner-toast]',
                )
                .evaluateAll((elements) =>
                    elements
                        .filter(
                            (element) =>
                                !getComputedStyle(element)
                                    .fontFamily.replaceAll('"', '')
                                    .startsWith('Manrope Variable'),
                        )
                        .map(
                            (element) =>
                                element.tagName + '.' + element.className,
                        ),
                );
            expect(mismatches).toEqual([]);
            if (path === '/settings/profile') {
                for (const mode of ['Light', 'Dark']) {
                    await page
                        .getByRole('radio', { name: mode, exact: true })
                        .click();
                    await page.screenshot({
                        path: `design/previews/typography-${portal}-${mode.toLowerCase()}.png`,
                    });
                }
                await page.setViewportSize({ width: 390, height: 1000 });
                expect(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <= innerWidth,
                    ),
                ).toBe(true);
                await page.setViewportSize({ width: 1920, height: 1000 });
            }
        }
        expect(
            await page.evaluate(() =>
                performance
                    .getEntriesByType('resource')
                    .some((resource) =>
                        /manrope-latin-wght-normal.*\.woff2/.test(
                            resource.name,
                        ),
                    ),
            ),
        ).toBe(true);
        await page.getByRole('button', { name: 'Logout', exact: true }).click();
        await page.waitForURL(/\/$/);
    }
    expect(fontErrors).toEqual([]);
});
