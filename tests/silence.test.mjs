import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSilenceIntervals, applyJumpCut } from '../src/lib/silence.js';
import { createProject, createVideoItem } from '../src/lib/project.js';
import { toFileUrl } from '../src/lib/util.js';

test('detectSilenceIntervals detects silent middle segment with padding', () => {
    // 40 bars/sec -> 4 seconds = 160 bars: loud [0..40), silent [40..120), loud [120..160)
    const peaks = new Array(160).fill(0.5);
    for (let i = 40; i < 120; i++) peaks[i] = 0.01;

    const intervals = detectSilenceIntervals(peaks, 40, {
        threshold: 0.04,
        minDuration: 0.45,
        padding: 0.08,
        srcStart: 0,
        duration: 4,
        speed: 1,
    });

    assert.equal(intervals.length, 1);
    assert.ok(intervals[0].start > 1.0 && intervals[0].start < 1.15);
    assert.ok(intervals[0].end > 2.85 && intervals[0].end < 3.0);
    assert.ok(intervals[0].duration > 1.7);
});

test('applyJumpCut splits clip around silence and ripple-shifts following clips', () => {
    const p = createProject();
    const vTrack = p.tracks.find((t) => t.type === 'video').id;
    const clip1 = createVideoItem({ id: 'm1', name: 'Clip 1', duration: 4 }, vTrack, 0);
    const clip2 = createVideoItem({ id: 'm2', name: 'Clip 2', duration: 3 }, vTrack, 4);
    p.items.push(clip1, clip2);

    const res = applyJumpCut(p, clip1.id, [{ start: 1.0, end: 2.5, duration: 1.5 }]);
    assert.equal(res.cutCount, 1);
    assert.ok(Math.abs(res.savedTime - 1.5) < 1e-6);

    const videos = res.project.items
        .filter((i) => i.type === 'video')
        .sort((a, b) => a.timelineStart - b.timelineStart);
    assert.equal(videos.length, 3);
    assert.equal(videos[0].duration, 1.0);
    assert.equal(videos[1].timelineStart, 1.0);
    assert.equal(videos[1].duration, 1.5);
    assert.equal(videos[1].sourceStart, 2.5);
    assert.equal(videos[2].mediaId, 'm2');
    assert.ok(Math.abs(videos[2].timelineStart - 2.5) < 1e-6);
});

test('toFileUrl uses wispflow-media:// in Electron and file:// in browser fallback', () => {
    const sample = 'C:\\Users\\demo\\Videos\\test clip.mp4';
    const origWindow = globalThis.window;
    try {
        delete globalThis.window;
        assert.equal(toFileUrl(sample), 'file:///C:/Users/demo/Videos/test%20clip.mp4');

        globalThis.window = { electronAPI: {} };
        assert.equal(
            toFileUrl(sample),
            'wispflow-media://local/?p=' + encodeURIComponent(sample)
        );
    } finally {
        if (origWindow === undefined) delete globalThis.window;
        else globalThis.window = origWindow;
    }
});
