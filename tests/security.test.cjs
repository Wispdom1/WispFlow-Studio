const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');

test('Discord integration files and dependencies are completely removed', () => {
    assert.equal(fs.existsSync(path.join(rootDir, 'bot-panel.cjs')), false);
    assert.equal(fs.existsSync(path.join(rootDir, 'bot-panel.bat')), false);

    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const discordDeps = Object.keys(allDeps).filter((d) => d.toLowerCase().includes('discord'));
    assert.deepEqual(discordDeps, []);

    const envExample = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
    assert.equal(/DISCORD_/i.test(envExample), false);
});

test('electron.cjs enforces hardened webPreferences and update integrity verification', () => {
    const src = fs.readFileSync(path.join(rootDir, 'electron.cjs'), 'utf8');
    assert.match(src, /nodeIntegration:\s*false/);
    assert.match(src, /contextIsolation:\s*true/);
    assert.match(src, /webSecurity:\s*true/);
    assert.match(src, /sandbox:\s*true/);
    assert.match(src, /scheme:\s*'wispflow-media'/);
    assert.match(src, /will-navigate/);
    assert.match(src, /setWindowOpenHandler/);
    assert.match(src, /updateVerifier\.verifyUpdatePackage/);
    assert.match(src, /verifiedUpdateStore/);
});
