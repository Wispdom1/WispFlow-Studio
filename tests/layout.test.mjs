import test from 'node:test';
import assert from 'node:assert/strict';
import { evenInt, fitSize, overlayScale, buildBaseOps } from '../src/lib/layout.js';

test('evenInt rounds values to even integers >= 2', () => {
    assert.equal(evenInt(1081), 1082);
    assert.equal(evenInt(1), 2);
    assert.equal(evenInt(1920), 1920);
});

test('fitSize preserves aspect ratio within bounding box', () => {
    const box = fitSize(16 / 9, 1920, 1080);
    assert.equal(box.w, 1920);
    assert.equal(box.h, 1080);

    const tall = fitSize(16 / 9, 1080, 1920);
    assert.equal(tall.w, 1080);
    assert.ok(tall.h < 1080);
});

test('overlayScale scales relative to reference width', () => {
    assert.equal(overlayScale(1920, '16:9'), 1);
    assert.equal(overlayScale(3840, '16:9'), 2);
});

test('buildBaseOps produces blit op for standard 16:9 layout', () => {
    const ops = buildBaseOps({
        outW: 1920,
        outH: 1080,
        srcW: 1920,
        srcH: 1080,
        settings: { outputFormat: '16:9', layoutMode: 'standart' },
    });
    assert.ok(Array.isArray(ops) && ops.length >= 1);
    assert.equal(ops[ops.length - 1].kind, 'blit');
});
