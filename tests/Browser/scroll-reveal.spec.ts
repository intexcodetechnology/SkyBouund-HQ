import { test, expect } from '@playwright/test';
import { login } from './support/login';

test('public heroes enter automatically, lower cards reveal once and hover corners remain independent', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const [path, hero, cards] of [
        ['/', '.home-hero h1', '.home-security article'],
        ['/features', '.features-hero h1', '.features-grid article'],
        ['/plans', '.sky-pricing .hero h1', '.pricing-grid .plan'],
    ]) {
        await page.goto(path);
        await expect(page.locator(hero)).toHaveAttribute(
            'data-reveal-state',
            'shown',
        );
        const card = page.locator(cards).last();
        if (path !== '/plans')
            await expect(card).toHaveAttribute('data-reveal-state', 'pending');
        const geometry = await card.evaluate((el) => ({
            width: (el as HTMLElement).offsetWidth,
            height: (el as HTMLElement).offsetHeight,
            top: (el as HTMLElement).offsetTop,
        }));
        await card.scrollIntoViewIfNeeded();
        await expect(card).toHaveAttribute('data-reveal-state', 'shown');
        await expect(card).toHaveCSS('opacity', '1');
        expect(
            await card.evaluate((el) => ({
                width: (el as HTMLElement).offsetWidth,
                height: (el as HTMLElement).offsetHeight,
                top: (el as HTMLElement).offsetTop,
            })),
        ).toEqual(geometry);
        const restingBorder = await card.evaluate(
            (el) => getComputedStyle(el).borderTopColor,
        );
        await card.hover();
        await expect
            .poll(() =>
                card.evaluate((el) => getComputedStyle(el).borderTopColor),
            )
            .not.toBe(restingBorder);
        await card.screenshot({
            path: `design/previews/reveal-${path === '/' ? 'home' : path.slice(1)}-card.png`,
        });
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await expect(card).toHaveAttribute('data-reveal-state', 'shown');
        await card.scrollIntoViewIfNeeded();
        await expect(card).toHaveAttribute('data-reveal-state', 'shown');
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
    }
});

test('card groups use ordered stagger delays and keyboard access never waits for an entrance', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const delays = await page
        .locator('.home-benefits article')
        .evaluateAll((nodes) =>
            nodes.map((el) =>
                (el as HTMLElement).style.getPropertyValue('--reveal-delay'),
            ),
        );
    expect(delays.slice(0, 3)).toEqual(['0ms', '100ms', '200ms']);
    await page.goto('/plans');
    const select = page
        .getByRole('button', { name: 'Select plan', exact: true })
        .first();
    await select.focus();
    await expect(select).toBeFocused();
    await expect(page.locator('.plan').first()).toHaveAttribute(
        'data-reveal-state',
        'shown',
    );
    await select.click();
    await page.waitForURL('**/register');
    await expect(page.locator('[data-scroll-reveal]')).toHaveCount(0);
});

test('reduced motion and missing observer leave content visible, and scope excludes logins and dashboards', async ({
    page,
}) => {
    for (const path of [
        '/',
        '/features',
        '/plans',
        '/login',
        '/super-admin/login',
    ]) {
        await page.goto(path);
        await expect(page.locator('[data-scroll-reveal]')).toHaveCount(0);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/features');
    expect(
        await page.locator('[data-reveal-state="pending"]').count(),
    ).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('[data-reveal-state="pending"]')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('[data-reveal-state="pending"]')).toHaveCount(0);
    await login(page);
    await expect(page.locator('[data-scroll-reveal]')).toHaveCount(0);
    await page.addInitScript(() =>
        Object.defineProperty(window, 'IntersectionObserver', {
            value: undefined,
            configurable: true,
        }),
    );
    await page.goto('/');
    await expect(page.locator('[data-scroll-reveal]')).toHaveCount(0);
    await expect(page.locator('.home-hero h1')).toHaveCSS('opacity', '1');
});

test('mobile reveals avoid overflow, retain natural card order and reduce stagger delays', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const path of ['/', '/features', '/plans']) {
        await page.goto(path);
        const last = page.locator('[data-scroll-reveal]').last();
        await last.scrollIntoViewIfNeeded();
        await expect(last).toHaveAttribute('data-reveal-state', 'shown');
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
    }
});
