const fs = require('fs');
const path = require('path');

const wishesDir = path.join(__dirname, 'src', 'assets', 'images', 'wishes');
const backgroundsDir = path.join(__dirname, 'src', 'assets', 'images', 'backgrounds');
const maxFreuDir = path.join(__dirname, 'src', 'assets', 'images', 'max-freu');
const harryPotterDir = path.join(__dirname, 'src', 'assets', 'images', 'harry-potter');
const outputFile = path.join(__dirname, 'src', 'assets', 'image-data.json');

console.log('📋 Generating image list...');

function getNumericFiles(directory) {
    if (!fs.existsSync(directory)) {
        console.warn(`⚠️ Directory not found: ${directory}`);
        return [];
    }

    // Numeric names, from the folder itself and from its `webp/` subfolder
    // (the source images may already have been replaced by the webp ones).
    const names = new Set();
    const collect = (dir) => {
        for (const f of fs.readdirSync(dir)) {
            if (!/\.(png|jpe?g|webp)$/i.test(f)) { continue; }
            if (/_original\./i.test(f)) { continue; } // ignore kept originals
            const name = path.parse(f).name;
            if (!isNaN(parseInt(name))) { names.add(name); }
        }
    };
    collect(directory);
    const webpDir = path.join(directory, 'webp');
    if (fs.existsSync(webpDir)) { collect(webpDir); }

    return [...names].sort((a, b) => parseInt(a) - parseInt(b));
}

const wishes = getNumericFiles(wishesDir);
const maxFreu = getNumericFiles(maxFreuDir);
const harryPotter = getNumericFiles(harryPotterDir);
const backgrounds = getNumericFiles(backgroundsDir);

const imageData = {
    wishes: wishes,
    'max-freu': maxFreu,
    'harry-potter': harryPotter,
    backgrounds: backgrounds
};

fs.writeFileSync(outputFile, JSON.stringify(imageData, null, 2));

console.log(`✅ Saved to ${outputFile}`);
console.log(`   - Wishes: ${wishes.length}`);
console.log(`   - Max Frei: ${maxFreu.length}`);
console.log(`   - Harry Potter: ${harryPotter.length}`);
console.log(`   - Backgrounds: ${backgrounds.length}`);
