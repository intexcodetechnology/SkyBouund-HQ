import { test, expect } from '@playwright/test';

test('unconfigured subscription design has no invented offers and stays responsive and dark', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.route('**/plans', async (route) => {
        const response = await route.fetch();
        if (route.request().headers()['x-inertia']) {
            const data = await response.json();
            data.props.plans = [];
            data.props.signupAvailable = false;
            await route.fulfill({ response, json: data });
        } else await route.fulfill({ response });
    });
    await page
        .getByRole('link', { name: 'Start auto-dialing' })
        .first()
        .click();
    await page.waitForURL('**/plans');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'One command centre.A plan that grows with you.',
    );
    await expect(page.locator('.plan')).toHaveCount(3);
    await expect(
        page.getByRole('button', { name: 'Not yet available', exact: true }),
    ).toHaveCount(3);
    await expect(
        page.getByRole('button', { name: 'Select plan', exact: true }),
    ).toHaveCount(0);
    await expect(
        page.getByText('Subscriptions are not available for purchase yet.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Yearly', exact: true }).click();
    await expect(
        page.getByRole('button', { name: 'Yearly', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        page.getByText('Yearly prices and plan limits have not been published'),
    ).toHaveCount(3);
    await page.getByRole('button', { name: 'Monthly', exact: true }).click();
    await page.getByText('Can I subscribe right now?', { exact: true }).click();
    await expect(page.locator('details').first()).toHaveAttribute('open', '');
    for (const width of [1440, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(page.getByRole('radiogroup')).toHaveCount(0);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.locator('#nprogress').waitFor({ state: 'hidden' });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
            path: `design/previews/subscription-reference-${width}.png`,
            fullPage: true,
        });
    }
    await expect(
        page.getByRole('link', { name: 'Terms & Conditions', exact: true }),
    ).toHaveAttribute('href', '/legal/terms');
    await expect(
        page.getByRole('link', { name: 'Privacy Policy', exact: true }),
    ).toHaveAttribute('href', '/legal/privacy');
    expect(errors).toEqual([]);
});

test('configured subscription offers use server prices, cycles and existing checkout selection', async ({
    page,
}) => {
    await page.goto('/');
    const loading = page.waitForResponse(
        (r) =>
            r.url().endsWith('/plans') && !!r.request().headers()['x-inertia'],
    );
    await page
        .getByRole('link', { name: 'Start auto-dialing' })
        .first()
        .click();
    const response = await loading;
    const { props } = await response.json();
    expect(props.plans.length).toBeGreaterThan(0);
    expect(props.signupAvailable).toBe(true);
    await page.goto('/pricing');
    for (const cycle of ['monthly', 'yearly'] as const) {
        await page
            .getByRole('button', {
                name: cycle === 'monthly' ? 'Monthly' : 'Yearly',
                exact: true,
            })
            .click();
        for (const plan of props.plans) {
            const card = page.locator('.plan').filter({
                has: page.getByRole('heading', {
                    name: plan.name,
                    exact: true,
                }),
            });
            const amount = plan[cycle + '_amount'];
            await expect(card.locator('.price strong')).toHaveText(
                amount
                    ? new Intl.NumberFormat('en-MY', {
                          style: 'currency',
                          currency: 'MYR',
                      }).format(amount / 100)
                    : 'Not offered',
            );
            if (!amount) await expect(card.getByRole('button')).toBeDisabled();
        }
    }
    await page.getByRole('button', { name: 'Monthly', exact: true }).click();
    if (
        !(await page
            .getByRole('button', { name: 'Select plan', exact: true })
            .count())
    )
        await page.getByRole('button', { name: 'Yearly', exact: true }).click();
    await page
        .getByRole('button', { name: 'Select plan', exact: true })
        .first()
        .click();
    await page.waitForURL('**/register');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
});
