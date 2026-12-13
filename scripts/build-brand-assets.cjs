// Preserve the approved raster artwork. No tracing, recoloring or generated symbol.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { chromium } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
const read = (file) => PNG.sync.read(fs.readFileSync(path.join(root, file)));
const write = (file, data) => fs.writeFileSync(path.join(root, file), data);
function crop(image, x, y, width, height) {
    const result = new PNG({ width, height });
    PNG.bitblt(image, result, x, y, width, height, 0, 0);
    return PNG.sync.write(result);
}

(async () => {
    fs.mkdirSync(path.join(root, 'public/brand'), { recursive: true });
    // Tight crop of the supplied full lockup, retaining its original navy backdrop.
    write('public/brand/skybound-logo.png', crop(read('design/brand/source/skybound-logo-approved.png'), 320, 208, 1628, 308));
    // The automatic cutout introduced edge artifacts. Keep the original RGB artwork
    // and clean only its alpha matte: foreground mint/cyan/white is much brighter
    // than the navy backdrop. Soft edge coverage preserves original antialiasing.
    const transparentLogo = read('public/brand/skybound-logo.png');
    for (let at = 0; at < transparentLogo.data.length; at += 4) {
        const coverage = Math.max(0, Math.min(1, (Math.max(transparentLogo.data[at], transparentLogo.data[at + 1]) - 40) / 80));
        transparentLogo.data[at + 3] = Math.round(transparentLogo.data[at + 3] * coverage);
    }
    write('public/brand/skybound-logo-transparent.png', PNG.sync.write(transparentLogo));
    const approved = read('design/brand/source/skybound-icon-approved.png');
    let left = approved.width, top = approved.height, right = 0, bottom = 0;
    for (let y = 0; y < approved.height; y++) {
        for (let x = 0; x < approved.width; x++) {
            if (!approved.data[(y * approved.width + x) * 4 + 3]) continue;
            left = Math.min(left, x); top = Math.min(top, y);
            right = Math.max(right, x); bottom = Math.max(bottom, y);
        }
    }
    // Trim transparent outer canvas only; keep the complete original icon tile.
    const side = Math.max(right - left + 1, bottom - top + 1);
    left = Math.max(0, Math.min(approved.width - side, Math.floor((left + right + 1 - side) / 2)));
    top = Math.max(0, Math.min(approved.height - side, Math.floor((top + bottom + 1 - side) / 2)));
    const icon = crop(approved, left, top, side, side);
    write('public/brand/skybound-icon.png', icon);
    const browser = await chromium.launch({ channel: 'msedge' });
    try {
        const page = await browser.newPage();
        await page.setContent('<canvas></canvas>');
        const sizes = new Map();
        for (const size of [16, 32, 48, 64, 180, 192, 256, 512]) {
            const encoded = await page.evaluate(async ({ data, size }) => {
                const image = new Image();
                image.src = 'data:image/png;base64,' + data;
                await image.decode();
                const canvas = document.querySelector('canvas');
                canvas.width = canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(image, 0, 0, size, size);
                return canvas.toDataURL('image/png').split(',')[1];
            }, { data: icon.toString('base64'), size });
            sizes.set(size, Buffer.from(encoded, 'base64'));
        }
        for (const size of [16, 32]) write(`public/brand/favicon-${size}.png`, sizes.get(size));
        for (const size of [192, 512]) write(`public/brand/app-icon-${size}.png`, sizes.get(size));
        write('public/apple-touch-icon.png', sizes.get(180));
        // Multi-resolution PNG-backed ICO supported by modern browsers and Windows.
        const icoSizes = [16, 32, 48, 64, 256];
        const directory = Buffer.alloc(6 + 16 * icoSizes.length);
        directory.writeUInt16LE(1, 2); directory.writeUInt16LE(icoSizes.length, 4);
        let offset = directory.length;
        icoSizes.forEach((size, index) => {
            const at = 6 + index * 16, png = sizes.get(size);
            directory[at] = directory[at + 1] = size === 256 ? 0 : size;
            directory.writeUInt16LE(1, at + 4); directory.writeUInt16LE(32, at + 6);
            directory.writeUInt32LE(png.length, at + 8); directory.writeUInt32LE(offset, at + 12);
            offset += png.length;
        });
        write('public/favicon.ico', Buffer.concat([directory, ...icoSizes.map((size) => sizes.get(size))]));
        // Raster wrapper preserves the approved artwork for existing SVG favicon URLs.
        write('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><image width="256" height="256" href="data:image/png;base64,${sizes.get(256).toString('base64')}"/></svg>`);
        console.log('Prepared approved logo, transparent icon, favicon sizes and mobile app icons.');
    } finally { await browser.close(); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
