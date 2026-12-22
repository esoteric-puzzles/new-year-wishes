/**
 * Bakes the ornate frame into every Harry-Potter picture.
 *
 * For each numbered image N.<png|jpg> in src/assets/images/harry-potter:
 *   - the untouched original is kept as  N_original.<png|jpg>
 *   - the framed result is written as   N.png
 *
 * The frame is drawn over the picture and clipped to the frame's opening, but
 * the frame is stretched with 9 slices (exactly like `border-image` with
 * `slice 135` / border `16cqw` in the app), so the ornate corners keep their
 * shape no matter the picture's aspect ratio. Anything outside the frame stays
 * transparent, so nothing of the picture can show beyond the frame.
 *
 * Run:  node bake-frame.js            (all images)
 *       node bake-frame.js 1 4 28     (only the listed images)
 */
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const FRAME_PATH = path.join(__dirname, 'src', 'assets', 'images', 'frame', 'ornate-frame.png');
const DIR = path.join(__dirname, 'src', 'assets', 'images', 'harry-potter');
const SLICE = 135; // source pixels of each 9-slice corner
const BORDER = 0.16; // border width as a fraction of the picture width (== 16cqw in CSS)
const OPENING_GROW = 5; // px the opening is grown under the rail to avoid a seam

const canvasOf = (w, h) => {
    const c = createCanvas(w, h);
    return [c, c.getContext('2d')];
};

/** Draws `src` into `ctx` at (0,0,tw,th) using 9-slice with the given border. */
const nineSlice = (ctx, src, tw, th, border) => {
    const sw = src.width;
    const sh = src.height;
    const xs = [0, SLICE, sw - SLICE];
    const xw = [SLICE, sw - 2 * SLICE, SLICE];
    const xt = [0, border, tw - border];
    const xtw = [border, tw - 2 * border, border];
    const ys = [0, SLICE, sh - SLICE];
    const yh = [SLICE, sh - 2 * SLICE, SLICE];
    const yt = [0, border, th - border];
    const yth = [border, th - 2 * border, border];
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            ctx.drawImage(src, xs[c], ys[r], xw[c], yh[r], xt[c], yt[r], xtw[c], yth[r]);
        }
    }
};

/**
 * Builds a mask whose opaque area is exactly the frame's opening (grown a few
 * pixels so the picture tucks under the gold rail).
 */
async function buildOpening(frame) {
    const w = frame.width;
    const h = frame.height;
    const [canvas, ctx] = canvasOf(w, h);
    ctx.drawImage(frame, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    const opaque = (x, y) => data[(y * w + x) * 4 + 3] > 16;

    const outside = new Uint8Array(w * h);
    const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const k = y * w + x;
        if (outside[k] || opaque(x, y)) return;
        outside[k] = 1;
        stack.push(x, y);
    };
    const stack = [];
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (stack.length) {
        const y = stack.pop();
        const x = stack.pop();
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    }

    // Largest enclosed transparent pocket == the frame's opening.
    const label = new Int32Array(w * h).fill(-1);
    let hole = -1;
    let holeSize = 0;
    for (let start = 0; start < w * h; start++) {
        const sx = start % w;
        const sy = (start - sx) / w;
        if (outside[start] || label[start] !== -1 || opaque(sx, sy)) continue;
        const id = start;
        const queue = [start];
        label[start] = id;
        let size = 0;
        while (queue.length) {
            const k = queue.pop();
            size++;
            const x = k % w;
            const y = (k - x) / w;
            for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                const n = ny * w + nx;
                if (outside[n] || label[n] !== -1 || opaque(nx, ny)) continue;
                label[n] = id;
                queue.push(n);
            }
        }
        if (size > holeSize) { holeSize = size; hole = id; }
    }

    let opening = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) opening[i] = label[i] === hole ? 1 : 0;

    // Grow the opening so the picture goes a little under the rail.
    for (let step = 0; step < OPENING_GROW; step++) {
        const next = opening.slice();
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const k = y * w + x;
                if (opening[k]) continue;
                if ((x > 0 && opening[k - 1]) || (x < w - 1 && opening[k + 1]) ||
                    (y > 0 && opening[k - w]) || (y < h - 1 && opening[k + w])) {
                    next[k] = 1;
                }
            }
        }
        opening = next;
    }

    const [mask, mctx] = canvasOf(w, h);
    const img = mctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
        img.data[i * 4] = 0;
        img.data[i * 4 + 1] = 0;
        img.data[i * 4 + 2] = 0;
        img.data[i * 4 + 3] = opening[i] ? 255 : 0;
    }
    mctx.putImageData(img, 0, 0);
    return mask;
}

async function bake(name, frame, opening) {
    const find = (base) => ['.png', '.jpg', '.jpeg']
        .map((ext) => path.join(DIR, base + ext))
        .find((p) => fs.existsSync(p));

    // Already baked before? then the untouched source is the *_original file.
    let originalPath = find(`${name}_original`);
    let sourcePath = find(name);
    if (!sourcePath && !originalPath) {
        console.warn(`   ⏭️  ${name}: source image not found, skipping`);
        return false;
    }

    const ext = path.extname(originalPath || sourcePath);
    if (!originalPath) {
        originalPath = path.join(DIR, `${name}_original${ext}`);
        fs.copyFileSync(sourcePath, originalPath);
        console.log(`   💾 original → ${path.basename(originalPath)}`);
    }
    const readFrom = originalPath;

    const picture = await loadImage(readFrom);
    const w = picture.width;
    const h = picture.height;
    const border = Math.round(BORDER * w);

    const [photo, pctx] = canvasOf(w, h);
    pctx.drawImage(picture, 0, 0);

    // Keep only the opening. Done by hand because node-canvas' `destination-in`
    // clears the colour channels (leaving black) when the source is a canvas.
    const [maskCanvas, maskCtx] = canvasOf(w, h);
    nineSlice(maskCtx, opening, w, h, border);
    const photoData = pctx.getImageData(0, 0, w, h);
    const maskData = maskCtx.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) {
        photoData.data[i * 4 + 3] = Math.round(photoData.data[i * 4 + 3] * maskData.data[i * 4 + 3] / 255);
    }
    pctx.putImageData(photoData, 0, 0);

    const [out, octx] = canvasOf(w, h);
    octx.drawImage(photo, 0, 0);
    nineSlice(octx, frame, w, h, border);

    const outPath = path.join(DIR, `${name}.png`);
    fs.writeFileSync(outPath, out.toBuffer('image/png'));
    // Drop a leftover JPEG source now that the framed PNG carries the picture.
    if (ext !== '.png' && sourcePath && fs.existsSync(sourcePath)) fs.unlinkSync(sourcePath);
    console.log(`   ✅ ${name}.png  (${w}x${h})`);
    return true;
}

async function main() {
    const frame = await loadImage(FRAME_PATH);
    const opening = await buildOpening(frame);
    console.log(`🖼️  Baking frame into images of ${DIR}\n`);

    const only = process.argv.slice(2);
    const names = (only.length
        ? only
        : fs.readdirSync(DIR)
            .filter((f) => /\.(png|jpe?g)$/i.test(f) && !/_original/i.test(f))
            .map((f) => path.parse(f).name)
            .filter((n) => !isNaN(parseInt(n, 10))))
        .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

    let done = 0;
    for (const name of names) {
        if (await bake(name, frame, opening)) done++;
    }
    console.log(`\n🎉 Baked ${done} image(s). Originals kept as *_original.*`);
}

main().catch((error) => {
    console.error('❌ Bake failed:', error);
    process.exit(1);
});
