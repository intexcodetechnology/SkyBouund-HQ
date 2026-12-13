import { test, expect, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { login } from './support/login';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const logoUrl = '/brand/skybound-logo-transparent.png?v=sb-5';
const iconUrl = '/brand/skybound-icon.png?v=sb-4';

async function loaded(logo: Locator) {
    await expect(logo).toBeVisible();
    await expect
        .poll(() =>
            logo.evaluate(
                (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
            ),
        )
        .toBe(true);
    await expect(logo).toHaveCSS('filter', 'none');
    const dimensions = await logo.evaluate((el: HTMLImageElement) => ({
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
        ratio: el.naturalWidth / el.naturalHeight,
    }));
    expect(dimensions.width / dimensions.height).toBeCloseTo(
        dimensions.ratio,
        1,
    );
    return dimensions;
}

test('deployment logo is a lossless crop of the approved artwork and metadata icons load at the correct sizes', async ({
    page,
    request,
}) => {
    const approved = PNG.sync.read(
        readFileSync('design/brand/source/skybound-logo-approved.png'),
    );
    const deployed = PNG.sync.read(
        readFileSync('public/brand/skybound-logo.png'),
    );
    expect([deployed.width, deployed.height]).toEqual([1628, 308]);
    for (let row = 0; row < deployed.height; row++) {
        const offset = ((row + 208) * approved.width + 320) * 4;
        expect(
            deployed.data
                .subarray(
                    row * deployed.width * 4,
                    (row + 1) * deployed.width * 4,
                )
                .equals(
                    approved.data.subarray(offset, offset + deployed.width * 4),
                ),
        ).toBe(true);
    }
    const transparent = PNG.sync.read(
        readFileSync('public/brand/skybound-logo-transparent.png'),
    );
    expect([transparent.width, transparent.height]).toEqual([1628, 308]);
    const rgbSource = [],
        rgbTransparent = [];
    let clearPixels = 0;
    for (let at = 0; at < deployed.data.length; at += 4) {
        rgbSource.push(
            deployed.data[at],
            deployed.data[at + 1],
            deployed.data[at + 2],
        );
        rgbTransparent.push(
            transparent.data[at],
            transparent.data[at + 1],
            transparent.data[at + 2],
        );
        if (transparent.data[at + 3] === 0) clearPixels++;
    }
    expect(Buffer.from(rgbTransparent).equals(Buffer.from(rgbSource))).toBe(
        true,
    );
    expect(clearPixels / (1628 * 308)).toBeGreaterThan(0.65);
    expect(transparent.data[(307 * 1628 + 1600) * 4 + 3]).toBe(0);
    const approvedIcon = PNG.sync.read(
        readFileSync('design/brand/source/skybound-icon-approved.png'),
    );
    const icon = PNG.sync.read(readFileSync('public/brand/skybound-icon.png'));
    expect([icon.width, icon.height]).toEqual([1234, 1234]);
    for (let row = 0; row < icon.height; row++) {
        const offset = (row + 20) * approvedIcon.width * 4;
        expect(
            icon.data
                .subarray(row * icon.width * 4, (row + 1) * icon.width * 4)
                .equals(
                    approvedIcon.data.subarray(offset, offset + icon.width * 4),
                ),
        ).toBe(true);
    }
    for (const [file, size] of [
        ['/brand/favicon-16.png', 16],
        ['/brand/favicon-32.png', 32],
        ['/apple-touch-icon.png', 180],
        ['/brand/app-icon-192.png', 192],
        ['/brand/app-icon-512.png', 512],
    ] as const) {
        const response = await request.get(file + '?v=sb-4');
        expect(response.ok()).toBe(true);
        const png = PNG.sync.read(await response.body());
        expect([png.width, png.height]).toEqual([size, size]);
    }
    const ico = await (await request.get('/favicon.ico?v=sb-4')).body();
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(5);
    const manifest = await (
        await request.get('/site.webmanifest?v=sb-4')
    ).json();
    expect(
        manifest.icons.map((entry: { sizes: string }) => entry.sizes),
    ).toEqual(['192x192', '512x512']);
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
        'href',
        '/site.webmanifest?v=sb-4',
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
        'href',
        '/apple-touch-icon.png?v=sb-4',
    );
    expect(
        await page
            .locator('link[rel="icon"]')
            .evaluateAll((links) =>
                links.every((el) => el.getAttribute('href')?.includes('sb-4')),
            ),
    ).toBe(true);
});

test('public pages use the approved full logo on desktop and mobile without recoloring or overflow', async ({
    page,
}) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const path of [
            '/',
            '/pricing',
            '/login',
            '/super-admin/login',
            '/register',
            '/forgot-password',
            '/reset-password/branding-check?email=branding%40skybound.test',
            '/legal/terms',
            '/legal/privacy',
        ]) {
            await page.goto(path);
            const logos = page.locator('img.skybound-wordmark:visible');
            expect(await logos.count()).toBeGreaterThan(0);
            for (const logo of await logos.all()) {
                await expect(logo).toHaveAttribute('src', logoUrl);
                await loaded(logo);
            }
            await expect(page.locator('html')).toHaveClass(/dark/);
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth > innerWidth,
                ),
            ).toBe(false);
            await expect(
                page.locator(
                    'img[src*="skybound-logo.svg"],use[href*="skybound-symbol.svg"]',
                ),
            ).toHaveCount(0);
            if (path === '/' || path === '/login')
                await page.screenshot({
                    path: `design/previews/branding-${path === '/' ? 'landing' : 'login'}-${width}.png`,
                });
        }
    }
    expect(errors).toEqual([]);
});

test('both portals share approved expanded and collapsed branding in both themes and retain sidebar widths', async ({
    page,
}) => {
    test.setTimeout(120000);
    let reference: unknown;
    for (const portal of ['admin', 'subscriber'] as const) {
        await login(
            page,
            portal === 'admin' ? '.local/e2e-platform-login.json' : undefined,
        );
        const sidebar = page.locator('.hq-sidebar');
        if (
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .count()
        )
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        for (const theme of ['Light', 'Dark']) {
            await sidebar
                .getByRole('radio', { name: theme, exact: true })
                .click();
            await expect(sidebar).toHaveCSS('width', '290px');
            const full = sidebar.locator('img.skybound-wordmark');
            await expect(full).toHaveAttribute('src', logoUrl);
            const dimensions = await loaded(full);
            if (reference) expect(dimensions).toEqual(reference);
            else reference = dimensions;
            await page.screenshot({
                path: `design/previews/branding-${portal}-${theme.toLowerCase()}.png`,
            });
            await page
                .getByRole('button', { name: 'Collapse sidebar', exact: true })
                .click();
            await expect(sidebar).toHaveCSS('width', '80px');
            await expect(full).toBeHidden();
            const icon = sidebar.locator('img.skybound-icon');
            await expect(icon).toHaveAttribute('src', iconUrl);
            await loaded(icon);
            const box = await icon.boundingBox();
            expect(Math.abs(box!.x + box!.width / 2 - 40)).toBeLessThanOrEqual(
                0.5,
            );
            await page
                .getByRole('button', { name: 'Expand sidebar', exact: true })
                .click();
        }
        await page.goto('/settings/profile');
        await loaded(sidebar.locator('img.skybound-wordmark'));
        if (portal === 'subscriber') {
            await page.goto('/billing');
            await loaded(page.locator('img.skybound-wordmark:visible').first());
            await page.goto('/dashboard');
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page
            .getByRole('button', { name: 'Open navigation', exact: true })
            .click();
        await loaded(sidebar.locator('img.skybound-wordmark'));
        await sidebar.screenshot({
            path: `design/previews/branding-${portal}-mobile.png`,
        });
        await sidebar
            .getByRole('button', { name: 'Logout', exact: true })
            .click();
        await page.waitForURL(/\/$/);
        await page.setViewportSize({ width: 1440, height: 1000 });
    }
});
