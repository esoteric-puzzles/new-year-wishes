/**
 * Re-encodes the webp artwork at sizes that match how it is actually shown,
 * so the shipped site is much lighter:
 *
 *   - each source is downscaled to at most `width` px (never upscaled),
 *   - then encoded to webp with a tuned quality,
 *   - files with transparency keep lossless alpha.
 *
 * Originals are never touched (and stay in the git history); only the webp
 * files are rewritten.
 *
 * Run with:  node optimize-images.js
 */
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cwebp = require('cwebp-bin').default || require('cwebp-bin');

const IMAGES = path.join(__dirname, 'src', 'assets', 'images');

/** Folders whose webp live in a `webp/` subfolder. */
const FOLDERS = [
    { dir: 'harry-potter', width: 1100, q: 84 },
    { dir: 'backgrounds', width: 1920, q: 82 },
    { dir: 'symbols', width: 170, q: 86, alpha: 100 },
    { dir: 'frame', width: 1000, q: 88, alpha: 100 },
    { dir: 'icon', width: 320, q: 88, alpha: 100 }
];

/** Folders whose webp live next to the source. */
const FLAT_FOLDERS = [
    { dir: 'button', width: 1000, q: 88, alpha: 100 },
    { dir: 'omut', width: 1200, q: 86, alpha: 100 }
];

/** Loose images directly in src/assets/images. */
const ROOT_FILES = [
    { file: 'title.png', width: 1400, q: 88, alpha: 100 },
    { file: 'wish-title.png', width: 1400, q: 88, alpha: 100 },
    { file: 'symbols-title.png', width: 1400, q: 88, alpha: 100 }
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyw-opt-'));

const kb = (p) => (fs.existsSync(p) ? fs.statSync(p).size / 1024 : 0);

/** Downscales `source` to `width` (if wider) and returns the path to use. */
const downscale = (source, width) => {
    const out = path.join(tmpDir, 'r-' + path.basename(source));
    const dims = execSync(`sips -g pixelWidth "${source}"`).toString();
    const w = parseInt(dims.match(/pixelWidth:\s*(\d+)/)[1], 10);
    if (w <= width) {
        return source;
    }
    execSync(`sips --resampleWidth ${width} "${source}" --out "${out}"`, { stdio: 'ignore' });
    return out;
};

const encode = (source, webpPath, plan) => {
    const input = downscale(source, plan.width);
    const alpha = plan.alpha ? ` -alpha_q ${plan.alpha}` : '';
    const before = kb(webpPath);
    execSync(`"${cwebp}" -q ${plan.q}${alpha} -m 6 "${input}" -o "${webpPath}"`, { stdio: 'ignore' });
    const after = kb(webpPath);
    return { before, after };
};

let totalBefore = 0;
let totalAfter = 0;

const handle = (source, webpPath, plan, label) => {
    if (!fs.existsSync(source)) {
        return;
    }
    const { before, after } = encode(source, webpPath, plan);
    totalBefore += before;
    totalAfter += after;
    console.log(`  ${label}: ${before.toFixed(0)} → ${after.toFixed(0)} КБ`);
};

for (const plan of FOLDERS) {
    const dir = path.join(IMAGES, plan.dir);
    if (!fs.existsSync(dir)) { continue; }
    console.log(`📁 ${plan.dir}`);
    for (const file of fs.readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f) && !/_original/i.test(f))) {
        const name = path.parse(file).name;
        handle(path.join(dir, file), path.join(dir, 'webp', `${name}.webp`), plan, name);
    }
}

for (const plan of FLAT_FOLDERS) {
    const dir = path.join(IMAGES, plan.dir);
    if (!fs.existsSync(dir)) { continue; }
    console.log(`📁 ${plan.dir} (in place)`);
    for (const file of fs.readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f) && !/_original/i.test(f))) {
        const name = path.parse(file).name;
        handle(path.join(dir, file), path.join(dir, `${name}.webp`), plan, name);
    }
}

console.log('📁 root artwork');
for (const plan of ROOT_FILES) {
    const name = path.parse(plan.file).name;
    handle(path.join(IMAGES, plan.file), path.join(IMAGES, `${name}.webp`), plan, name);
}

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\n🎉 webp: ${(totalBefore / 1024).toFixed(1)} МБ → ${(totalAfter / 1024).toFixed(1)} МБ ` +
    `(−${(100 - totalAfter / totalBefore * 100).toFixed(0)}%)`);
