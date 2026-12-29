import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createProject,
    createVideoItem,
    createTextItem,
    buildProgram,
    activeVideoItemsAt,
    orderedOverlays,
    isActiveAt,
    normalizeFormat,
    splitItemAt,
    OUTPUT_SIZES,
} from '../src/lib/project.js';

test('normalizeFormat maps legacy and standard aspect ratios', () => {
    assert.equal(normalizeFormat('vertical'), '9:16');
    assert.equal(normalizeFormat('horizontal'), '16:9');
    assert.equal(normalizeFormat('2:1'), '2:1');
    assert.equal(normalizeFormat('unknown-format'), '9:16');
});

test('OUTPUT_SIZES defines 1080p, 2K, and 4K dimensions for 16:9 and 9:16', () => {
    assert.deepEqual(OUTPUT_SIZES['1080p']['16:9'], [1920, 1080]);
    assert.deepEqual(OUTPUT_SIZES['2K']['16:9'], [2560, 1440]);
    assert.deepEqual(OUTPUT_SIZES['4K']['16:9'], [3840, 2160]);
    assert.deepEqual(OUTPUT_SIZES['1080p']['9:16'], [1080, 1920]);
});

test('buildProgram and activeVideoItemsAt resolve timeline playback state', () => {
    const p = createProject();
    const vTrack = p.tracks.find((t) => t.type === 'video').id;
    const tTrack = p.tracks.find((t) => t.type === 'overlay').id;
    const clip1 = createVideoItem({ id: 'media-1', name: 'Clip 1', duration: 5 }, vTrack, 0);
    const clip2 = createVideoItem({ id: 'media-2', name: 'Clip 2', duration: 4 }, vTrack, 5);
    const text1 = createTextItem(tTrack, 2);
    p.items.push(clip1, clip2, text1);

    const prog = buildProgram(p);
    assert.equal(prog.end, 9);
    assert.equal(activeVideoItemsAt(p, 2.5).length, 1);
    assert.equal(activeVideoItemsAt(p, 2.5)[0].mediaId, 'media-1');
    assert.equal(activeVideoItemsAt(p, 6.0)[0].mediaId, 'media-2');
    assert.equal(orderedOverlays(p).filter((it) => isActiveAt(it, 2.5)).length, 1);
});

test('splitItemAt divides a video clip into two contiguous segments', () => {
    const p = createProject();
    const clip = createVideoItem({ id: 'media-1', name: 'Clip 1', duration: 10 }, 'v1', 0);
    clip.sourceStart = 2;
    p.items.push(clip);

    const res = splitItemAt(p, clip.id, 4);
    assert.ok(res && res.project);
    const videos = res.project.items.filter((i) => i.type === 'video').sort((a, b) => a.timelineStart - b.timelineStart);
    assert.equal(videos.length, 2);
    assert.equal(videos[0].duration, 4);
    assert.equal(videos[1].timelineStart, 4);
    assert.equal(videos[1].duration, 6);
    assert.equal(videos[1].sourceStart, 6);
});
