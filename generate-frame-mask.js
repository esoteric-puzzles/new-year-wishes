/**
 * Builds the alpha mask used to hide everything that would otherwise show
 * outside the ornate picture frame.
 *
 * The frame is not a plain rectangle: it has a transparent margin outside its
 * contour, and open filigree ("eyes") inside the ornament. A rectangular
 * picture would show through all of them, so it looks like the picture leaks
 * out of the frame. This mask clips the picture to the frame's inner opening:
 * every transparent part of the frame shows the page background instead.
 *
 *   outside = fully transparent pixels reachable from the border
 *   hole    = the transparent opening in the middle (the largest enclosed
 *             transparent region) -> stays opaque in the mask, the picture is
 *             visible exactly there and tucked under the gold rail
 *   eyes    = all other enclosed transparent regions -> transparent in the
 *             mask, so the background shows through the open scrollwork
 *
 * The result is meant to be applied with the same 9-slice geometry as the
 * frame itself (slice 135, border width 16cqw), so it lines up at any size.
 *
 * Run with:  node generate-frame-mask.js
 */
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src', 'assets', 'images', 'frame', 'ornate-frame.png');
const OUT = path.join(__dirname, 'src', 'assets', 'images', 'frame', 'ornate-frame-mask.png');

/** Alpha at or below this counts as transparent. */
const ALPHA_THRESHOLD = 16;

async function main() {
    if (!fs.existsSync(SRC)) {
        console.error(`❌ Frame artwork not found: ${SRC}`);
        process.exit(1);
    }

    const img = await loadImage(SRC);
    const w = img.width;
    const h = img.height;

    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const data = ctx.getImageData(0, 0, w, h).data;
    const opaque = (x, y) => data[(y * w + x) * 4 + 3] > ALPHA_THRESHOLD;

    // Flood fill the transparent pixels reachable from the image border:
    // that is everything "outside" the frame's outer contour.
    const outside = new Uint8Array(w * h);
    const stack = [];
    const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const k = y * w + x;
        if (outside[k] || opaque(x, y)) return;
        outside[k] = 1;
        stack.push(x, y);
    };
    for (let x = 0; x < w; x++) {
        push(x, 0);
        push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
        push(0, y);
        push(w - 1, y);
    }
    while (stack.length) {
        const y = stack.pop();
        const x = stack.pop();
        push(x + 1, y);
        push(x - 1, y);
        push(x, y + 1);
        push(x, y - 1);
    }

    // Label the enclosed transparent pockets (transparent pixels that are not
    // reachable from the border). The largest pocket is the frame's opening.
    const label = new Int32Array(w * h).fill(-1);
    let hole = -1;
    let holeSize = 0;
    for (let start = 0; start < w * h; start++) {
        const sx = start % w;
        const sy = (start - sx) / w;
        if (outside[start] || label[start] !== -1 || opaque(sx, sy)) continue;
        const id = start; // unique per pocket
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
        if (size > holeSize) {
            holeSize = size;
            hole = id;
        }
    }

    const mask = ctx.createImageData(w, h);
    let hiddenCount = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const k = y * w + x;
            // Keep the picture only inside the opening; hide it everywhere the
            // frame is transparent (margin + open filigree), and let the frame
            // cover it wherever the frame is opaque.
            const hidden = !opaque(x, y) && label[k] !== hole;
            if (hidden) hiddenCount++;
            mask.data[k * 4] = 0;
            mask.data[k * 4 + 1] = 0;
            mask.data[k * 4 + 2] = 0;
            mask.data[k * 4 + 3] = hidden ? 0 : 255;
        }
    }
    ctx.putImageData(mask, 0, 0);

    fs.writeFileSync(OUT, canvas.toBuffer('image/png'));
    console.log(`✅ ornate-frame-mask.png  (${w}x${h}, opening ${(holeSize / (w * h) * 100).toFixed(1)}%, hidden ${(hiddenCount / (w * h) * 100).toFixed(1)}%)`);
}

main().catch((error) => {
    console.error('❌ Frame mask generation failed:', error);
    process.exit(1);
});
