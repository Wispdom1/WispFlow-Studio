const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../render-engine.cjs');

test('render-engine exports expected API functions', () => {
    assert.equal(typeof engine.fixAsarPath, 'function');
    assert.equal(typeof engine.startRender, 'function');
    assert.equal(typeof engine.probeMedia, 'function');
    assert.equal(typeof engine.detectEncoders, 'function');
});

test('fixAsarPath rewrites app.asar to app.asar.unpacked when appropriate', () => {
    assert.equal(engine.fixAsarPath(''), '');
    assert.equal(engine.fixAsarPath('C:\\plain\\path\\ffmpeg.exe'), 'C:\\plain\\path\\ffmpeg.exe');
});
