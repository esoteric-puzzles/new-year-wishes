/**
 * Builds a *text-free* version of the Harry Potter mode button from the
 * reference screenshot, so a live label can be drawn on top.
 *
 * The plaque's fill is an almost purely vertical gradient, so the baked-in
 * lettering is removed by stretching a clean vertical strip (taken from the
 * empty area between the left sparkle and the text) across the text region.
 * The sparkles and the border are left untouched.
 *
 * Usage: node scripts/button/extract-button-plate.js
 */
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const SRC = path.join(HERE, 'reference.png');
const OUT = path.join(HERE, 'hp-button-plate.png');

// Cropped region of the reference that contains the plaque (with its border).
const CROP = { x: 17, y: 18, w: 763, h: 137 };

// In cropped coordinates (reference minus CROP.x).
const TEXT = { x: 182, w: 402 };   // where the lettering sits
const EDGE_L = 172;                // clean columns just outside the lettering
const EDGE_R = 615;

function isBackgroundish(r, g, b) {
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

    // 1) Erase the baked text: the plaque fill is an almost purely vertical
    //    gradient, so each column in the text region is rebuilt by blending the
    //    two clean columns that flank it. That leaves no visible seams.
    const id = octx.getImageData(0, 0, w, h);
    const d = id.data;
    const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    for (let x = TEXT.x; x < TEXT.x + TEXT.w; x++) {
        const t = (x - TEXT.x) / (TEXT.w - 1);
        for (let y = 0; y < h; y++) {
            const L = at(EDGE_L, y);
            const R = at(EDGE_R, y);
            const i = (y * w + x) * 4;
            d[i] = Math.round(L[0] * (1 - t) + R[0] * t);
            d[i + 1] = Math.round(L[1] * (1 - t) + R[1] * t);
            d[i + 2] = Math.round(L[2] * (1 - t) + R[2] * t);
        }
    }
    octx.putImageData(id, 0, 0);

    // 2) Drop the surrounding tan background with a flood fill from the edges.
    const id2 = octx.getImageData(0, 0, w, h);
    const dd = id2.data;
    const at2 = (x, y) => { const i = (y * w + x) * 4; return [dd[i], dd[i + 1], dd[i + 2]]; };

    const visited = new Uint8Array(w * h);
    const queue = [];
    const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const k = y * w + x;
        if (visited[k]) return;
        const [r, g, b] = at2(x, y);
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
        const c = at2(x, y);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nk = ny * w + nx;
            if (visited[nk]) continue;
            const nc = at2(nx, ny);
            if (isBackgroundish(nc[0], nc[1], nc[2]) && closeTo(c, nc, 26)) {
                visited[nk] = 1;
                queue.push(nx, ny);
            }
        }
        dd[k * 4 + 3] = 0;
        cleared++;
    }

    octx.putImageData(id2, 0, 0);
    fs.writeFileSync(OUT, out.toBuffer('image/png'));
    console.log(`✅ ${path.relative(process.cwd(), OUT)}  ${w}x${h}  (${cleared} background pixels removed)`);
})();
