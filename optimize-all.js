/**
 * Runs the full asset pipeline: webp conversion, blurhash generation and the
 * image list.
 *
 * By default it only adds what is missing (existing webp files and blurhashes
 * are skipped). Pass --force (or set FORCE=1) to rebuild everything from
 * scratch.
 *
 *   npm run optimize:all
 *   npm run optimize:all -- --force
 *   npm run optimize:all:force
 */
const { spawnSync } = require('child_process');

const force = process.argv.slice(2).includes('--force') ||
    process.env.FORCE === '1' || process.env.FORCE === 'true' ||
    process.env.npm_config_force === 'true'; // set when npm eats the --force flag
const flag = force ? ['--force'] : [];

const steps = [
    ['convert-to-webp.js', 'webp'],
    ['generate-blurhash.js', 'blurhashes'],
    ['generate-image-list.js', 'image list'],
];

console.log(force
    ? '⚙️  optimize:all — FORCE: пересобираю всё заново\n'
    : '⚙️  optimize:all — добавляю только новое\n');

for (const [script, label] of steps) {
    console.log(`\n=== ${label} ===`);
    const res = spawnSync(process.execPath, [script, ...flag], { stdio: 'inherit' });
    if (res.status !== 0) {
        console.error(`❌ ${script} завершился с ошибкой`);
        process.exit(res.status || 1);
    }
}

console.log('\n🎉 optimize:all готово');
