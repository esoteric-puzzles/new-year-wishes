/**
 * Publishes the production build to the `gh-pages` branch.
 *
 * `ng deploy` (angular-cli-ghpages) clones the whole repository before pushing,
 * which is very slow for this repo (~500 MB of source artwork). This script
 * instead builds, then pushes the `dist` folder straight to `gh-pages` from a
 * throwaway repository - no clone, so it is a fraction of the time.
 *
 * Run with:  npm run deploy
 */
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIST = path.join(__dirname, 'dist', 'newyear-wishes', 'browser');
const REMOTE = 'git@github.com:esoteric-puzzles/new-year-wishes.git';
const BRANCH = 'gh-pages';
const BASE_HREF = '/new-year-wishes/';

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

console.log('📦 Building (production)...');
run(`npx ng build --configuration production --base-href=${BASE_HREF}`);

// SPA fallback + tell GitHub Pages not to run Jekyll.
fs.copyFileSync(path.join(DIST, 'index.html'), path.join(DIST, '404.html'));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

console.log('🚀 Publishing to gh-pages (no clone)...');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nyw-deploy-'));
try {
    run('git init -q', tmp);
    run(`git checkout -q -b ${BRANCH}`, tmp);
    fs.cpSync(DIST, tmp, { recursive: true });
    run('git add -A', tmp);
    run('git -c user.name="deploy" -c user.email="deploy@local" commit -q -m "deploy"', tmp);
    run(`git push -f ${REMOTE} ${BRANCH}`, tmp);
    console.log('✅ Published.');
} finally {
    fs.rmSync(tmp, { recursive: true, force: true });
}
