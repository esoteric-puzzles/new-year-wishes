/**
 * Turns the single raster frame artwork (scripts/frame-source.png, 1536x1024)
 * into pieces that can stretch to any size:
 *
 *   frame.webp        corners + straight rails only  -> used with `border-image`
 *   snitch.webp       winged ball + sparkle trail    -> pinned to the top edge
 *   star-bottom.webp  star medallion                 -> pinned to the bottom edge
 *
 * The medallions sit in the middle of the top/bottom edges, so a naive 9-slice
 * would squash them. They are therefore cut out of the frame and layered back
 * on top at a fixed aspect ratio.
 *
 * Run with:  node generate-frame.js   (then: npm run convert:webp)
 */
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const SOURCE = path.join(__dirname, 'scripts', 'frame-source.png');
const OUT_DIR = path.join(__dirname, 'src', 'assets', 'images', 'frame');

/** Horizontal crop that removes the transparent margin around the artwork. */
const CROP_X = 150;
const CROP_W = 1236;
const IMG_H = 1024;

/**
 * Everything below is expressed in source-image pixels (1536 x 1024).
 * `frame.png` is the horizontally cropped image, so subtract CROP_X for it.
 */
const LAYOUT = {
    /** where the rails run (used to rebuild the edge under the medallions) */
    topRail: { y: 84, h: 46, cleanSrcX: 452, cleanW: 26, gapFrom: 430, gapTo: 1090, aboveTo: 84, middleTo: 262 },
    bottomRail: { y: 934, h: 30, cleanSrcX: 1000, cleanW: 50, gapFrom: 588, gapTo: 962, y0: 886, y1: 1004 },

    /** medallion crops, centred on the artwork's centre line (x = 768) */
    snitch: { x: 337, y: 0, w: 862, h: 262, railY: 84, railH: 46, fade: 72 },
    star: { x: 583, y: 880, w: 370, h: 130, railY: 930, railH: 34, fade: 46 }
};

const canvasOf = (w, h) => {
    const c = createCanvas(w, h);
    return [c, c.getContext('2d')];
};

/** Copies a rectangle of a context into a fresh canvas. */
const copyRegion = (ctx, x, y, w, h) => {
    const [c, cx] = canvasOf(w, h);
    cx.drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
    return c;
};

/**
 * Multiplies the alpha of the rows used by the edge rail with a horizontal
 * ramp, so a medallion blends into the (stretched) rail instead of showing its
 * own tapered ends in the middle of the frame.
 */
const fadeRailEnds = (ctx, w, y0, h, fade) => {
    const image = ctx.getImageData(0, y0, w, h);
    const d = image.data;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const edge = Math.min(x, w - 1 - x);
            const k = Math.min(1, edge / fade);
            d[(y * w + x) * 4 + 3] = Math.round(d[(y * w + x) * 4 + 3] * k);
        }
    }
    ctx.putImageData(image, 0, y0);
};

async function main() {
    if (!fs.existsSync(SOURCE)) {
        console.error(`❌ Source artwork not found: ${SOURCE}`);
        process.exit(1);
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });

    const src = await loadImage(SOURCE);
    const { topRail, bottomRail, snitch, star } = LAYOUT;

    // ---------------------------------------------------------------- frame
    const [frameCanvas, frame] = canvasOf(CROP_W, IMG_H);
    frame.drawImage(src, CROP_X, 0, CROP_W, IMG_H, 0, 0, CROP_W, IMG_H);

    // Clean slice of each rail, copied before anything is erased.
    const topClean = copyRegion(frame, topRail.cleanSrcX - CROP_X, topRail.y, topRail.cleanW, topRail.h);
    const bottomClean = copyRegion(frame, bottomRail.cleanSrcX - CROP_X, bottomRail.y, bottomRail.cleanW, bottomRail.h);

    // Top edge: drop the wings / trail / ball / star bar, then rebuild the rail.
    frame.clearRect(snitch.x - CROP_X, 0, snitch.w, topRail.aboveTo);
    frame.clearRect(topRail.gapFrom - CROP_X, topRail.aboveTo,
        topRail.gapTo - topRail.gapFrom, topRail.middleTo - topRail.aboveTo);
    frame.drawImage(topClean, 0, 0, topRail.cleanW, topRail.h,
        topRail.gapFrom - CROP_X, topRail.y, topRail.gapTo - topRail.gapFrom, topRail.h);

    // Bottom edge: drop the star medallion, rebuild that part of the rail.
    frame.clearRect(bottomRail.gapFrom - CROP_X, bottomRail.y0,
        bottomRail.gapTo - bottomRail.gapFrom, bottomRail.y1 - bottomRail.y0);
    frame.drawImage(bottomClean, 0, 0, bottomRail.cleanW, bottomRail.h,
        bottomRail.gapFrom - CROP_X, bottomRail.y, bottomRail.gapTo - bottomRail.gapFrom, bottomRail.h);

    fs.writeFileSync(path.join(OUT_DIR, 'frame.png'), frameCanvas.toBuffer('image/png'));
    console.log('✅ frame.png        (corners + stretchable rails)');

    // --------------------------------------------------------------- snitch
    const [snitchCanvas, snitchCtx] = canvasOf(snitch.w, snitch.h);
    snitchCtx.drawImage(src, snitch.x, snitch.y, snitch.w, snitch.h, 0, 0, snitch.w, snitch.h);
    fadeRailEnds(snitchCtx, snitch.w, snitch.railY, snitch.railH, snitch.fade);
    fs.writeFileSync(path.join(OUT_DIR, 'snitch.png'), snitchCanvas.toBuffer('image/png'));
    console.log('✅ snitch.png       (winged ball, pinned to the top edge)');

    // ---------------------------------------------------------------- star
    const [starCanvas, starCtx] = canvasOf(star.w, star.h);
    starCtx.drawImage(src, star.x, star.y, star.w, star.h, 0, 0, star.w, star.h);
    fadeRailEnds(starCtx, star.w, star.railY - star.y, star.railH, star.fade);
    fs.writeFileSync(path.join(OUT_DIR, 'star-bottom.png'), starCanvas.toBuffer('image/png'));
    console.log('✅ star-bottom.png  (medallion, pinned to the bottom edge)');

    console.log('\n🎉 Frame assets written to src/assets/images/frame');
}

main().catch((error) => {
    console.error('❌ Frame generation failed:', error);
    process.exit(1);
});
