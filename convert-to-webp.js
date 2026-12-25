const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pngquant = require('pngquant-bin').default || require('pngquant-bin');
const cwebp = require('cwebp-bin').default || require('cwebp-bin');

// Re-converts existing webp files instead of skipping them. `--force` is also
// honoured when npm itself swallows it (npm exposes it as npm_config_force).
const FORCE = process.argv.includes('--force') ||
    process.env.FORCE === '1' || process.env.FORCE === 'true' ||
    process.env.npm_config_force === 'true';

const wishesDir = path.join(__dirname, 'src', 'assets', 'images', 'wishes');
const backgroundsDir = path.join(__dirname, 'src', 'assets', 'images', 'backgrounds');
const maxFreuDir = path.join(__dirname, 'src', 'assets', 'images', 'max-freu');
const harryPotterDir = path.join(__dirname, 'src', 'assets', 'images', 'harry-potter');
const iconDir = path.join(__dirname, 'src', 'assets', 'images', 'icon');
const frameDir = path.join(__dirname, 'src', 'assets', 'images', 'frame');
const buttonDir = path.join(__dirname, 'src', 'assets', 'images', 'button');
const omutDir = path.join(__dirname, 'src', 'assets', 'images', 'omut');
const symbolsDir = path.join(__dirname, 'src', 'assets', 'images', 'symbols');

console.log('🔄 Converting images to WebP...\n');

// Supported source formats: PNG and JPEG
const SOURCE_EXTENSIONS = /\.(png|jpe?g)$/i;

// The bundled cwebp is built without JPEG support. Detect JPEG by content, not
// by extension, so a mislabeled source (e.g. a JPEG saved as `.png`) still works.
const isJpeg = (p) => {
  try {
    const b = fs.readFileSync(p).subarray(0, 3);
    return b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
  } catch {
    return false;
  }
};

function convertDirectory(directory, dirName) {
  if (!fs.existsSync(directory)) {
    console.log(`📁 ${dirName}: folder not found, skipping\n`);
    return { stats: { converted: 0, skipped: 0 }, files: [] };
  }

  console.log(`📁 Processing ${dirName}...`);

  const files = fs.readdirSync(directory)
    .filter(f => SOURCE_EXTENSIONS.test(f))
    .filter(f => !/_original\./i.test(f)); // keep the untouched originals out of the derived assets

  let converted = 0;
  let skipped = 0;

  files.forEach(file => {
    const sourcePath = path.join(directory, file);
    const webpName = `${path.parse(file).name}.webp`;
    const webpDir = path.join(directory, 'webp');
    const webpPath = path.join(webpDir, webpName);
    const legacyWebpPath = path.join(directory, webpName); // Old location

    // Cleanup legacy WebP file if it exists
    if (fs.existsSync(legacyWebpPath)) {
      try {
        fs.unlinkSync(legacyWebpPath);
        console.log(`  🗑️  Removed legacy file: ${webpName}`);
      } catch (e) {
        console.error(`  ⚠️  Failed to remove legacy file: ${legacyWebpPath}`);
      }
    }

    // Ensure webp directory exists
    if (!fs.existsSync(webpDir)) {
      fs.mkdirSync(webpDir, { recursive: true });
    }

    // Check if WebP already exists (skipped unless --force)
    if (!FORCE && fs.existsSync(webpPath)) {
      skipped++;
      return;
    }

    let inputPath = sourcePath;
    let tempPngPath = null;

    try {
      // Transcode any JPEG source to a temporary PNG first (uses macOS `sips`).
      if (isJpeg(sourcePath)) {
        tempPngPath = path.join(os.tmpdir(), `nyw-${Date.now()}-${path.parse(file).name}.png`);
        execSync(`sips -s format png "${sourcePath}" --out "${tempPngPath}"`, { stdio: 'ignore' });
        inputPath = tempPngPath;
      }

      // Convert to WebP with high quality (90)
      // No intermediate pngquant step to preserve full color palette
      execSync(`"${cwebp}" -q 90 "${inputPath}" -o "${webpPath}"`, { stdio: 'ignore' });

      const sourceSize = fs.statSync(sourcePath).size;
      const webpSize = fs.statSync(webpPath).size;
      const savings = ((1 - webpSize / sourceSize) * 100).toFixed(1);

      console.log(`  ✅ ${file} → ${webpName} (${savings}% smaller)`);
      converted++;
    } catch (error) {
      console.log(`  ❌ ${file} - conversion failed`);
    } finally {
      if (tempPngPath && fs.existsSync(tempPngPath)) {
        fs.unlinkSync(tempPngPath);
      }
    }
  });

  console.log(`  ${converted} converted, ${skipped} skipped\n`);

  // Return list of valid numeric filenames for this directory
  return {
    stats: { converted, skipped },
    files: files
      .map(f => path.parse(f).name)
      .filter(name => !isNaN(parseInt(name))) // Only include numeric names (exclude 'main')
      .sort((a, b) => parseInt(a) - parseInt(b)) // Numeric sort
  };
}

// Loose images that live directly in `src/assets/images` (the heading artwork).
// They are not inside a numbered folder, so they are listed explicitly.
const imagesDir = path.join(__dirname, 'src', 'assets', 'images');
const ROOT_IMAGES = ['title.png', 'wish-title.png', 'symbols-title.png'];

function convertRootImages() {
  console.log('📁 Processing root assets (headings)...');
  let converted = 0;
  let skipped = 0;

  ROOT_IMAGES.forEach(file => {
    const sourcePath = path.join(imagesDir, file);
    if (!fs.existsSync(sourcePath)) {
      console.log(`  ⚠️  ${file} not found, skipping`);
      return;
    }
    const webpPath = path.join(imagesDir, `${path.parse(file).name}.webp`);
    if (!FORCE && fs.existsSync(webpPath)) {
      skipped++;
      return;
    }

    let inputPath = sourcePath;
    let tempPngPath = null;
    try {
      if (isJpeg(sourcePath)) {
        tempPngPath = path.join(os.tmpdir(), `nyw-root-${Date.now()}-${path.parse(file).name}.png`);
        execSync(`sips -s format png "${sourcePath}" --out "${tempPngPath}"`, { stdio: 'ignore' });
        inputPath = tempPngPath;
      }
      // `-alpha_q 100` keeps the transparent edges of the artwork crisp.
      execSync(`"${cwebp}" -q 90 -alpha_q 100 "${inputPath}" -o "${webpPath}"`, { stdio: 'ignore' });
      console.log(`  ✅ ${file} → ${path.parse(file).name}.webp`);
      converted++;
    } catch (error) {
      console.log(`  ❌ ${file} - conversion failed`);
    } finally {
      if (tempPngPath && fs.existsSync(tempPngPath)) {
        fs.unlinkSync(tempPngPath);
      }
    }
  });

  console.log(`  ${converted} converted, ${skipped} skipped\n`);
  return { stats: { converted, skipped } };
}

/**
 * Converts a folder IN PLACE (next to the source), for folders whose webp files
 * are used directly - e.g. `button/*.webp` and `omut/bowl.webp` - instead of
 * from a `webp/` subfolder.
 */
function convertFlatDirectory(dir, label) {
  console.log(`📁 Processing ${label} (in place)...`);
  let converted = 0;
  let skipped = 0;

  const files = fs.readdirSync(dir)
    .filter(f => SOURCE_EXTENSIONS.test(f))
    .filter(f => !/_original\./i.test(f));

  files.forEach(file => {
    const sourcePath = path.join(dir, file);
    const webpPath = path.join(dir, `${path.parse(file).name}.webp`);
    if (!FORCE && fs.existsSync(webpPath)) {
      skipped++;
      return;
    }

    let inputPath = sourcePath;
    let tempPngPath = null;
    try {
      if (isJpeg(sourcePath)) {
        tempPngPath = path.join(os.tmpdir(), `nyw-flat-${Date.now()}-${path.parse(file).name}.png`);
        execSync(`sips -s format png "${sourcePath}" --out "${tempPngPath}"`, { stdio: 'ignore' });
        inputPath = tempPngPath;
      }
      execSync(`"${cwebp}" -q 90 -alpha_q 100 "${inputPath}" -o "${webpPath}"`, { stdio: 'ignore' });
      console.log(`  ✅ ${file} → ${path.parse(file).name}.webp`);
      converted++;
    } catch (error) {
      console.log(`  ❌ ${file} - conversion failed`);
    } finally {
      if (tempPngPath && fs.existsSync(tempPngPath)) {
        fs.unlinkSync(tempPngPath);
      }
    }
  });

  console.log(`  ${converted} converted, ${skipped} skipped\n`);
  return { stats: { converted, skipped } };
}

// Convert wishes
const wishesData = convertDirectory(wishesDir, 'wishes');

// Convert backgrounds  
const bgData = convertDirectory(backgroundsDir, 'backgrounds');

// Convert Max Frei images
const maxFreuData = convertDirectory(maxFreuDir, 'max-freu');

// Convert Harry Potter images
const harryPotterData = convertDirectory(harryPotterDir, 'harry-potter');

// Convert icons (e.g. loading spinner)
const iconData = convertDirectory(iconDir, 'icon');

// Convert the adaptive frame pieces
const frameData = convertDirectory(frameDir, 'frame');

// Convert mode button artwork (used in place: button/*.webp)
const buttonData = convertFlatDirectory(buttonDir, 'button');

// Convert the omut bowl/ring artwork (used in place: omut/bowl.webp)
const omutData = convertFlatDirectory(omutDir, 'omut');

// Convert the symbol medallions (used from symbols/webp/)
const symbolsData = convertDirectory(symbolsDir, 'symbols');

// Convert the loose heading artwork in src/assets/images
const rootData = convertRootImages();

const total = wishesData.stats.converted + bgData.stats.converted + maxFreuData.stats.converted + harryPotterData.stats.converted + iconData.stats.converted + frameData.stats.converted + buttonData.stats.converted + omutData.stats.converted + symbolsData.stats.converted + rootData.stats.converted;
// Generate image-data.json with lists of files
// (MOVED to generate-image-list.js)
console.log(`\n🎉 Done! Converted ${total} images to WebP`);
console.log('💾 Original source files kept as fallback');




