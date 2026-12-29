const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const resolver = require('../ffmpeg-resolver.cjs');

test('isSafeExecutablePath rejects unsafe paths, metacharacters, and leading dashes', () => {
    assert.equal(resolver.isSafeExecutablePath(''), false);
    assert.equal(resolver.isSafeExecutablePath('-version'), false);
    assert.equal(resolver.isSafeExecutablePath('C:\\ffmpeg.exe & calc'), false);
    assert.equal(resolver.isSafeExecutablePath('C:\\ffmpeg\\bin\\ffmpeg.exe'), true);
});

test('validateFfmpegBinary verifies file existence and ffmpeg -version output', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-ff-'));
    const fakeExe = path.join(dir, 'ffmpeg.exe');
    fs.writeFileSync(fakeExe, 'stub');

    try {
        const ok = resolver.validateFfmpegBinary(fakeExe, {
            spawnSyncImpl: () => ({ status: 0, stdout: 'ffmpeg version 6.1.1' }),
        });
        assert.equal(ok, path.resolve(fakeExe));

        const badOutput = resolver.validateFfmpegBinary(fakeExe, {
            spawnSyncImpl: () => ({ status: 0, stdout: 'not-ffmpeg' }),
        });
        assert.equal(badOutput, null);

        const missing = resolver.validateFfmpegBinary(path.join(dir, 'missing.exe'), {
            spawnSyncImpl: () => ({ status: 0, stdout: 'ffmpeg version 6.1.1' }),
        });
        assert.equal(missing, null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('resolveFfmpegPath resolves configured/env FFmpeg and returns clear error when missing', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-ff2-'));
    const fakeExe = path.join(dir, 'ffmpeg.exe');
    fs.writeFileSync(fakeExe, 'stub');

    try {
        const found = resolver.resolveFfmpegPath({
            envPath: fakeExe,
            isPackaged: true,
            spawnSyncImpl: (cmd) => {
                if (cmd === path.resolve(fakeExe)) return { status: 0, stdout: 'ffmpeg version 7.0' };
                return { status: 1, stdout: '' };
            },
        });
        assert.equal(found.ok, true);
        assert.equal(found.source, 'env');
        assert.equal(found.path, path.resolve(fakeExe));

        const notFound = resolver.resolveFfmpegPath({
            envPath: '',
            isPackaged: true,
            spawnSyncImpl: () => ({ status: 1, stdout: '' }),
            devStaticLoader: () => fakeExe, // must NOT be used when isPackaged: true
        });
        assert.equal(notFound.ok, false);
        assert.match(notFound.error, /WISPFLOW_FFMPEG_PATH/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('package.json excludes ffmpeg-static from dependencies and packaging', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
    assert.equal(pkg.license, 'MIT');
    assert.equal(Boolean(pkg.dependencies && pkg.dependencies['ffmpeg-static']), false);
    assert.equal(pkg.build.files.some((f) => f.includes('ffmpeg-static')), false);
    assert.equal(pkg.build.asarUnpack.some((f) => f.includes('ffmpeg-static')), false);
});
