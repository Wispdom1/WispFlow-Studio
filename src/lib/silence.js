// src/lib/silence.js
// WispFlow Studio - Akıllı Sessizlik Dedektörü & Otomatik Jump-Cut Motoru

import { uid } from './util.js';
import { itemEnd } from './project.js';

/**
 * Peaks dizisi üzerinden sessiz duraksama aralıklarını milisaniyesine kadar bulur
 */
export function detectSilenceIntervals(peaks, bps = 40, {
    threshold = 0.04,   // 0.01 - 0.15 arası sessizlik genliği
    minDuration = 0.45, // 0.2 - 2.0 saniye arası minimum sessizlik süresi
    padding = 0.08,     // Kelime kesilmelerini önlemek için güvenli nefes tamponu
    srcStart = 0,
    duration = 0,
    speed = 1
} = {}) {
    if (!peaks || !peaks.length || duration <= 0) return [];

    const safeBps = Math.max(1, bps || 40);
    const effectiveDur = duration * speed;
    const startIdx = Math.max(0, Math.floor(srcStart * safeBps));
    const endIdx = Math.min(peaks.length, Math.ceil((srcStart + effectiveDur) * safeBps));
    const minBars = Math.max(2, Math.round(minDuration * safeBps));
    const padBars = Math.round(padding * safeBps);

    const silentIntervals = [];
    let inSilence = false;
    let silenceStart = 0;

    for (let i = startIdx; i < endIdx; i++) {
        const val = peaks[i] || 0;
        const isQuiet = val <= threshold;

        if (isQuiet && !inSilence) {
            inSilence = true;
            silenceStart = i;
        } else if (!isQuiet && inSilence) {
            inSilence = false;
            const len = i - silenceStart;
            if (len >= minBars) {
                // Nefes payı bırak (ilk ve son kelimenin hecelerini koru)
                const sPad = Math.min(i, silenceStart + padBars);
                const ePad = Math.max(silenceStart, i - padBars);
                if (ePad > sPad) {
                    const t0 = (sPad - startIdx) / (safeBps * speed);
                    const t1 = (ePad - startIdx) / (safeBps * speed);
                    if (t1 - t0 >= 0.15) {
                        silentIntervals.push({
                            start: t0,
                            end: t1,
                            duration: t1 - t0
                        });
                    }
                }
            }
        }
    }

    if (inSilence) {
        const len = endIdx - silenceStart;
        if (len >= minBars) {
            const sPad = Math.min(endIdx, silenceStart + padBars);
            const ePad = endIdx;
            if (ePad > sPad) {
                const t0 = (sPad - startIdx) / (safeBps * speed);
                const t1 = (ePad - startIdx) / (safeBps * speed);
                if (t1 - t0 >= 0.15) {
                    silentIntervals.push({
                        start: t0,
                        end: t1,
                        duration: t1 - t0
                    });
                }
            }
        }
    }

    return silentIntervals;
}

/**
 * Tespit edilen sessizlik aralıklarını kurgudan kesip atar ve boşlukları ripple ile kapatır
 */
export function applyJumpCut(project, itemId, silentIntervals) {
    const item = project.items.find((i) => i.id === itemId);
    if (!item || !silentIntervals || !silentIntervals.length) return project;

    // Sessizlik bölgelerini çıkartıp konuşma parçalarını (audible segments) hesapla
    const audibleSegments = [];
    let currentT = 0;

    for (const sil of silentIntervals) {
        if (sil.start > currentT + 0.05) {
            audibleSegments.push({
                offset: currentT,
                duration: sil.start - currentT
            });
        }
        currentT = Math.max(currentT, sil.end);
    }

    if (currentT < item.duration - 0.05) {
        audibleSegments.push({
            offset: currentT,
            duration: item.duration - currentT
        });
    }

    if (!audibleSegments.length) return project;

    // Yeni zaman çizelgesi kliplerini oluştur
    let runningTimelineStart = item.timelineStart;
    const newClips = audibleSegments.map((seg, idx) => {
        const clipId = idx === 0 ? item.id : uid(item.type);
        const sourceStart = (item.sourceStart || 0) + seg.offset * (item.speed || 1);
        const clip = {
            ...item,
            id: clipId,
            timelineStart: runningTimelineStart,
            duration: seg.duration,
            sourceStart,
            fadeIn: idx === 0 ? item.fadeIn : 0,
            fadeOut: idx === audibleSegments.length - 1 ? item.fadeOut : 0
        };
        runningTimelineStart += seg.duration;
        return clip;
    });

    const totalSavedTime = item.duration - (runningTimelineStart - item.timelineStart);
    const originalEnd = itemEnd(item);

    // Klibin sağındaki tüm sonraki klipleri sola kaydır (Ripple)
    const newItems = project.items.flatMap((i) => {
        if (i.id === itemId) return newClips;
        if (i.trackId === item.trackId && i.timelineStart >= originalEnd - 1e-4) {
            return [{ ...i, timelineStart: Math.max(0, i.timelineStart - totalSavedTime) }];
        }
        return [i];
    });

    return {
        project: {
            ...project,
            items: newItems
        },
        savedTime: totalSavedTime,
        cutCount: silentIntervals.length,
        newClipIds: newClips.map((c) => c.id)
    };
}
