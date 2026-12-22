/**
 * Extracts the Harry Potter mode button from the reference screenshot:
 *  - crops the plaque out of the artwork,
 *  - removes the surrounding tan background with a flood fill from the edges
 *    (so bright pixels *inside* the button, like the sparkle cores, survive),
 *  - writes a transparent PNG.
 *
 * Usage: node scripts/button/extract-button.js
 */
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const SRC = path.join(HERE, 'reference.png');
const OUT = path.join(HERE, 'hp-button.png');

// Cropped region of the reference that contains the plaque (with its border).
const CROP = { x: 5, y: 5, w: 728, h: 122 };

function isBackgroundish(r, g, b) {
    // Light tan of the surrounding artwork: warm, bright, red-dominant.
    return r > 198 && g > 168 && b > 126 && r >= g - 2;
}

function closeTo(a, b, t) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) <= t;
}

(async () => {
    const img = await loadImage(SRC);
    const src = createCanvas(img.width, img.height);
    const sctx = src.getContext('2d');
    sctx.drawImage(img, 0, 0);

    const { w, h } = CROP;
    const out = createCanvas(w, h);
    const octx = out.getContext('2d');
    octx.drawImage(src, CROP.x, CROP.y, w, h, 0, 0, w, h);

    const id = octx.getImageData(0, 0, w, h);
    const d = id.data;
    const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };

    // Flood fill from the border across smooth, tan-coloured pixels.
    const visited = new Uint8Array(w * h);
    const queue = [];
    const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const k = y * w + x;
        if (visited[k]) return;
        const [r, g, b] = at(x, y);
        if (!isBackgroundish(r, g, b)) return;
        visited[k] = 1;
        queue.push(x, y);
    };
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }

    let cleared = 0;
    while (queue.length) {
        const y = queue.pop();
        const x = queue.pop();
        const k = y * w + x;
        const c = at(x, y);
        // Grow into neighbours that are both tan-ish and colour-continuous.
        const nbrs = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (const [nx, ny] of nbrs) {
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nk = ny * w + nx;
            if (visited[nk]) continue;
            const nc = at(nx, ny);
            if (isBackgroundish(nc[0], nc[1], nc[2]) && closeTo(c, nc, 26)) {
                visited[nk] = 1;
                queue.push(nx, ny);
            }
        }
        d[k * 4 + 3] = 0;
        cleared++;
    }

    octx.putImageData(id, 0, 0);
    fs.writeFileSync(OUT, out.toBuffer('image/png'));
    console.log(`✅ ${path.relative(process.cwd(), OUT)}  ${w}x${h}  (${cleared} background pixels removed)`);
})();
