import { OUTPUT_SIZES, buildProgram, resolveSegments, orderedOverlays, visibleAudioItems, programSize, itemEnd, isOverlayVideo, trackOf, trackIndex } from './project.js';
import { buildBaseOps, pipGeometry, overlayScale, fitSize } from './layout.js';
import { rasterizeText, rasterizeImage } from './textRaster.js';
import { loadImage } from './images.js';
import { animDurOf } from './motion.js';

/**
 * Proje → FFmpeg render spec. Önizleme ile aynı kadraj / sıralama fonksiyonlarını kullanır.
 * exp = { resolution, fps, quality, encoder, normalize }
 */
export async function buildRenderSpec({ project, media, exp }) {
    const mediaMap = new Map(media.map((m) => [m.id, m]));
    const program = buildProgram(project);
    if (!program.entries.length) throw new Error('Zaman çizelgesinde video yok.');

    const used = new Set();
    project.items.forEach((i) => { if (i.mediaId) used.add(i.mediaId); });
    const missing = [...used].map((id) => mediaMap.get(id)).filter((m) => !m || m.missing || !m.path);
    if (missing.length) throw new Error('Eksik medya dosyası var: ' + missing.map((m) => m?.name || '?').join(', '));

    const fmt = project.settings.outputFormat;
    const [outW, outH] = OUTPUT_SIZES[exp.resolution][fmt];
    const { w: srcW, h: srcH } = programSize(program, mediaMap);
    const duration = program.end;
    const scale = overlayScale(outW, fmt);

    const segments = resolveSegments(program).map((s) => {
        const m = mediaMap.get(s.mediaId);
        const clip = project.items.find((i) => i.id === s.clipId);
        return {
            path: m.path, t0: s.t0, t1: s.t1, srcStart: s.srcStart, speed: s.speed, volume: s.volume, hasAudio: !!m.hasAudio,
            look: clip?.look || 'none', shake: clip?.shake || 0, flash: clip?.flash || 0,
            sharpen: clip?.sharpen ?? 0, saturation: clip?.saturation ?? 100, brightness: clip?.brightness ?? 0, contrast: clip?.contrast ?? 100, temperature: clip?.temperature ?? 0,
            chromaKey: !!clip?.chromaKey, chromaColors: clip?.chromaColors || (clip?.chromaColor ? [clip.chromaColor] : ['#00ff00']), chromaColor: clip?.chromaColor, chromaSim: clip?.chromaSim, chromaSmooth: clip?.chromaSmooth,
            xf: { x: clip?.videoX ?? 0.5, y: clip?.videoY ?? 0.5, s: clip?.videoScale ?? 1, r: clip?.videoRot ?? 0 },
            fadeIn: clip?.fadeIn || 0,
            fadeOut: clip?.fadeOut || 0,
        };
    });

    // Klip başına dönüştürme (ölçek / konum / döndürme): önizlemeyle (player.js) aynı hesap.
    // Dönüştürülmüş klip aralıklarında taban "oyun" katmanı gizlenir, yerine dönüştürülmüş kopya çizilir.
    const isDefaultXf = (x) => Math.abs(x.s - 1) < 1e-3 && Math.abs(x.x - 0.5) < 1e-3 && Math.abs(x.y - 0.5) < 1e-3 && !x.r;
    const xfRanges = segments.filter((s) => !isDefaultXf(s.xf)).map((s) => ({ t0: s.t0, t1: s.t1, xf: s.xf }));
    const ops = [];
    for (const { role, ...op } of buildBaseOps({ outW, outH, srcW, srcH, settings: project.settings })) {
        if (role !== 'game' || !xfRanges.length) { ops.push(op); continue; }
        ops.push({ ...op, skip: xfRanges.map((r) => [r.t0, r.t1]) });
        for (const r of xfRanges) {
            const dw = op.dst.w * r.xf.s, dh = op.dst.h * r.xf.s;
            const cx = r.xf.x === 0.5 ? op.dst.x + op.dst.w / 2 : r.xf.x * outW;
            const cy = r.xf.y === 0.5 ? op.dst.y + op.dst.h / 2 : r.xf.y * outH;
            ops.push({ ...op, dst: { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh }, only: [r.t0, r.t1], rot: r.xf.r, center: { x: cx, y: cy } });
        }
    }

    const layers = [];

    // Üst video katmanları (V2, V3 vb. - Yeşil ekran / Overlay videolar)
    const ovVideos = project.items
        .filter((it) => it.type === 'video' && isOverlayVideo(project, it))
        .map((it) => ({ it, idx: trackIndex(project, it.trackId) }))
        .sort((a, b) => (b.idx - a.idx) || (a.it.timelineStart - b.it.timelineStart));

    for (const { it } of ovVideos) {
        const tr = trackOf(project, it.trackId);
        if (!tr || !tr.visible) continue;
        if (it.timelineStart >= duration - 0.02) continue;
        const t0 = it.timelineStart, t1 = Math.min(duration, itemEnd(it));
        const m = mediaMap.get(it.mediaId);
        if (!m || !m.path) continue;
        const mw = m.width || 1280, mh = m.height || 720;
        const srcA = mw / Math.max(1, mh);
        const fit = fitSize(srcA, outW, outH);
        const vs = it.videoScale ?? 1.0;
        const dw = fit.w * vs;
        const dh = fit.h * vs;
        const cx = (it.videoX ?? 0.5) * outW;
        const cy = (it.videoY ?? 0.5) * outH;
        layers.push({
            kind: 'video',
            t0, t1,
            path: m.path,
            srcStart: it.sourceStart || 0,
            speed: it.speed || 1,
            x: Math.round(cx - dw / 2),
            y: Math.round(cy - dh / 2),
            w: Math.round(dw),
            h: Math.round(dh),
            rot: it.videoRot || 0,
            chromaKey: !!it.chromaKey,
            chromaColors: it.chromaColors || (it.chromaColor ? [it.chromaColor] : ['#00ff00']),
            chromaColor: it.chromaColor,
            chromaSim: it.chromaSim,
            chromaSmooth: it.chromaSmooth,
            look: it.look || 'none',
            sharpen: it.sharpen ?? 0, saturation: it.saturation ?? 100, brightness: it.brightness ?? 0, contrast: it.contrast ?? 100, temperature: it.temperature ?? 0,
            volume: it.volume ?? 1,
            hasAudio: !!m.hasAudio,
        });
    }

    for (const it of orderedOverlays(project)) {
        if (it.timelineStart >= duration - 0.02) continue;
        const t0 = it.timelineStart, t1 = Math.min(duration, itemEnd(it));
        if (it.type === 'zoom') {
            const g = pipGeometry(it, outW, outH, srcW, srcH);
            layers.push({ kind: 'pip', t0, t1, src: g.src, dst: g.dst, border: { w: Math.round((it.borderWidth || 0) * scale), color: it.borderColor }, chromaKey: !!it.chromaKey, chromaColors: it.chromaColors || (it.chromaColor ? [it.chromaColor] : ['#00ff00']), chromaColor: it.chromaColor, chromaSim: it.chromaSim, chromaSmooth: it.chromaSmooth });
        } else if (it.type === 'text') {
            if (!String(it.text || '').trim()) continue;
            const anim = it.anim || 'none';
            const ad = animDurOf(it);
            if (anim === 'typewriter') {
                const text = String(it.text);
                const steps = Math.min(16, Math.max(4, text.length));
                const frames = [];
                for (let i = 1; i <= steps; i++) {
                    const r = await rasterizeText({ ...it, text: text.slice(0, Math.ceil((i / steps) * text.length)) }, outW, outH, scale);
                    frames.push({ at: ((i - 1) / steps) * ad, png: r.png, x: r.x, y: r.y, w: r.w, h: r.h });
                }
                layers.push({ kind: 'pngseq', t0, t1, frames, fadeOut: it.fadeOut || 0 });
            } else {
                const r = await rasterizeText(it, outW, outH, scale);
                const skipFade = anim !== 'none' && anim !== 'shake';
                layers.push({
                    kind: 'png', t0, t1, x: r.x, y: r.y, w: r.w, h: r.h, png: r.png,
                    fadeIn: skipFade ? 0 : (it.fadeIn || 0), fadeOut: it.fadeOut || 0, anim, animDur: ad,
                });
            }
        } else if (it.type === 'image') {
            const m = mediaMap.get(it.mediaId);
            const img = m && (await loadImage(m.path));
            if (!img) continue;
            const r = await rasterizeImage(it, img, outW, outH);
            const anim = it.anim || 'none';
            const skipFade = anim !== 'none' && anim !== 'shake';
            layers.push({
                kind: 'png', t0, t1, x: r.x, y: r.y, w: r.w, h: r.h, png: r.png,
                fadeIn: skipFade ? 0 : (it.fadeIn || 0), fadeOut: it.fadeOut || 0, anim, animDur: animDurOf(it),
            });
        }
    }

    const audio = visibleAudioItems(project)
        .filter((it) => it.timelineStart < duration - 0.02)
        .map((it) => ({
            path: mediaMap.get(it.mediaId).path, t0: it.timelineStart, dur: it.duration, srcStart: it.sourceStart || 0,
            speed: it.speed || 1, volume: it.volume ?? 1, fadeIn: it.fadeIn || 0, fadeOut: it.fadeOut || 0,
        }));

    // Üst video katmanlarının ses kanallarını mix'e ekle
    for (const { it } of ovVideos) {
        const tr = trackOf(project, it.trackId);
        if (!tr || !tr.visible) continue;
        const m = mediaMap.get(it.mediaId);
        const vol = it.volume ?? 1;
        if (m?.hasAudio && vol > 0 && it.timelineStart < duration - 0.02) {
            audio.push({
                path: m.path,
                t0: it.timelineStart,
                dur: Math.min(it.duration, duration - it.timelineStart),
                srcStart: it.sourceStart || 0,
                speed: it.speed || 1,
                volume: vol,
                fadeIn: it.fadeIn || 0,
                fadeOut: it.fadeOut || 0,
            });
        }
    }

    const draft = exp.resolution === 'Taslak';
    return {
        outW, outH, fps: draft ? Math.min(30, exp.fps) : exp.fps, duration, srcW, srcH, segments, ops, layers, audio,
        encoder: exp.encoder, quality: draft ? 'balanced' : exp.quality, normalize: exp.normalize !== false,
        resolution: exp.resolution, upscaleClarity: exp.upscaleClarity !== false,
    };
}

/** Tahmini dosya boyutu (MB) — maxrate üst sınırına göre kaba hesap */
export function estimateSizeMB(duration, resolution, quality) {
    const mbps = { 'Taslak': { ultra: 6, high: 4, balanced: 3 }, '1080p': { ultra: 28, high: 18, balanced: 10 }, '2K': { ultra: 45, high: 30, balanced: 18 }, '4K': { ultra: 80, high: 55, balanced: 32 } }[resolution]?.[quality] || 20;
    return (duration * (mbps + 0.256)) / 8;
}