const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('@huggingface/transformers exports pipeline and env compatible with transcribe-worker.cjs', async () => {
    const mod = await import('@huggingface/transformers');
    assert.equal(typeof mod.pipeline, 'function');
    assert.ok(mod.env && typeof mod.env === 'object');
    assert.equal('cacheDir' in mod.env, true);
    assert.equal('allowLocalModels' in mod.env, true);
    assert.ok(mod.env.backends && mod.env.backends.onnx);
});

test('transcribe-worker.cjs imports @huggingface/transformers and guards modelSize & videoPath', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', 'transcribe-worker.cjs'), 'utf8');
    assert.match(src, /import\(['"]@huggingface\/transformers['"]\)/);
    assert.equal(src.includes('@xenova/transformers'), false);
    assert.match(src, /ALLOWED_WHISPER_MODELS/);
    assert.match(src, /resolvedVideoPath\.startsWith\('-'\)/);
});
