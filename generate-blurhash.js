const { encode } = require('blurhash');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');
const { createCanvas, loadImage } = require('canvas');

// `canvas` cannot decode webp, so webp inputs are decoded with `dwebp` (shipped
// next to `cwebp`) into a temporary png first.
const cwebpPath = require('cwebp-bin').default || require('cwebp-bin');
const dwebpPath = path.join(path.dirname(cwebpPath), 'dwebp');

/**
 * The images to hash for a folder: png/jpg files in the folder itself, plus
 * webp files from the folder and its `webp/` subfolder (so the pipeline keeps
 * working once the source pngs are gone). Same-named files are deduplicated.
 */
function collectSources(directory) {
    const sources = [];
    const seen = new Set();

    const add = (file, fullPath) => {
        const name = path.parse(file).name;
        if (seen.has(name)) { return; }
        seen.add(name);
        sources.push({ file, fullPath });
    };

    if (fs.existsSync(directory)) {
        for (const f of fs.readdirSync(directory)) {
            if (/\.(png|jpe?g)$/i.test(f) && !/_original\./i.test(f)) {
                add(f, path.join(directory, f));
            }
        }
        for (const f of fs.readdirSync(directory)) {
            if (/\.webp$/i.test(f)) { add(f, path.join(directory, f)); }
        }
    }
    const webpDir = path.join(directory, 'webp');
    if (fs.existsSync(webpDir)) {
        for (const f of fs.readdirSync(webpDir)) {
            if (/\.webp$/i.test(f)) { add(f, path.join(webpDir, f)); }
        }
    }

    return sources;
}

// Recomputes hashes that already exist instead of reusing them. `--force` is
// also honoured when npm itself swallows it (npm exposes it as npm_config_force).
const FORCE = process.argv.includes('--force') ||
    process.env.FORCE === '1' || process.env.FORCE === 'true' ||
    process.env.npm_config_force === 'true';

const wishesDir = path.join(__dirname, 'src', 'assets', 'images', 'wishes');
const outputFile = path.join(__dirname, 'src', 'assets', 'blurhash.json');

async function generateBlurhash(imagePath) {
  let source = imagePath;
  let tempPng = null;

  if (/\.webp$/i.test(imagePath)) {
    tempPng = path.join(
      os.tmpdir(),
      `blurhash-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.png`
    );
    execSync(`"${dwebpPath}" "${imagePath}" -o "${tempPng}"`, { stdio: 'ignore' });
    source = tempPng;
  }

  try {
    const image = await loadImage(source);
    const canvas = createCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    // Composite over a dark gold first: transparent artwork (the symbol
    // medallions) would otherwise blur into black corners.
    context.fillStyle = '#12100a';
    context.fillRect(0, 0, image.width, image.height);
    context.drawImage(image, 0, 0);

    const imageData = context.getImageData(0, 0, image.width, image.height);
    const blurhash = encode(imageData.data, imageData.width, imageData.height, 4, 3);

    return {
      hash: blurhash,
      width: image.width,
      height: image.height
    };
  } finally {
    if (tempPng) { fs.rmSync(tempPng, { force: true }); }
  }
}

async function processDirectory(dirPath, prefix = '', existingHashes = {}) {
  const blurhashes = {};

  if (!fs.existsSync(dirPath)) {
    console.warn(`Directory not found: ${dirPath}`);
    return {};
  } else {
    console.log(`Debug: Directory found: ${dirPath}`);
  }

  const files = collectSources(dirPath)
    .sort((a, b) => {
      const numA = parseInt(a.file.match(/\d+/)?.[0] || 0);
      const numB = parseInt(b.file.match(/\d+/)?.[0] || 0);
      return numA - numB;
    });

  let skipped = 0;
  let processed = 0;

  for (const { file, fullPath } of files) {
    const fileName = path.parse(file).name;
    const key = prefix ? `${prefix}/${fileName}` : fileName;

    if (!FORCE && existingHashes[key]) {
      blurhashes[key] = existingHashes[key];
      skipped++;
      continue;
    }

    try {
      console.log(`Processing: ${prefix ? prefix + '/' : ''}${file}...`);
      const data = await generateBlurhash(fullPath);
      blurhashes[key] = data;
      console.log(`✅ ${key}: ${data.hash.substring(0, 10)}... (${data.width}x${data.height})`);
      processed++;
    } catch (error) {
      console.error(`❌ Error processing ${file}:`, error.message);
    }
  }
  console.log(`  Stats: ${processed} new, ${skipped} reused`);
  return blurhashes;
}

async function processAllImages() {
  console.log('🎨 Generating blurhashes...\n');

  let existingHashes = {};
  if (fs.existsSync(outputFile)) {
    try {
      existingHashes = JSON.parse(fs.readFileSync(outputFile, 'utf8'));
      console.log('📚 Loaded existing hashes to skip regeneration');
    } catch (e) {
      console.warn('⚠️ Could not read existing blurhash.json, starting fresh.');
    }
  }

  console.log('\n📁 Processing wishes...');
  const wishesHashes = await processDirectory(
    path.join(__dirname, 'src', 'assets', 'images', 'wishes'),
    '', // No prefix for wishes
    existingHashes
  );

  console.log('\n📁 Processing max-freu...');
  const maxFreuHashes = await processDirectory(
    path.join(__dirname, 'src', 'assets', 'images', 'max-freu'),
    'max-freu', // Prefix
    existingHashes
  );

  console.log('\n📁 Processing harry-potter...');
  const harryPotterHashes = await processDirectory(
    path.join(__dirname, 'src', 'assets', 'images', 'harry-potter'),
    'harry-potter', // Prefix
    existingHashes
  );

  console.log('\n📁 Processing symbols...');
  const symbolsHashes = await processDirectory(
    path.join(__dirname, 'src', 'assets', 'images', 'symbols'),
    'symbols', // Prefix
    existingHashes
  );

  const allHashes = { ...wishesHashes, ...maxFreuHashes, ...harryPotterHashes, ...symbolsHashes };

  fs.writeFileSync(outputFile, JSON.stringify(allHashes, null, 2));
  console.log(`\n🎉 Done! Generated ${Object.keys(allHashes).length} blurhashes`);
  console.log(`📝 Saved to: ${outputFile}`);
}

processAllImages().catch(console.error);


