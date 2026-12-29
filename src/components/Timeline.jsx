import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Scissors, Trash2, Magnet, ZoomIn, ZoomOut, Eye, EyeOff, Lock, Unlock, Layers, Copy, Plus, X, Maximize2, Film, Music2, Sparkles, GripVertical, ChevronUp, ChevronDown, Volume2 } from 'lucide-react';
import {
    TRACK_H, itemEnd, trackOf, canDropOn, snapTime, snapRange, trimLeftPatch, trimRightPatch,
} from '../lib/project.js';
import { clamp, fmtTime, niceStep, newGesture, blurActive } from '../lib/util.js';
import { Btn } from './ui.jsx';

export const HEADER_W = 176;
const RULER_H = 28;
const MINOR_DIV = { 0.04: 2, 0.1: 5, 0.2: 4, 0.5: 5, 1: 5, 2: 4, 5: 5, 10: 5, 15: 3, 30: 3, 60: 6, 120: 4, 300: 5, 600: 5, 1800: 6, 3600: 6 };

const CLIP_STYLE = {
    video: 'bg-[#1a2233] border-[#3b8fd0]',
    audio: 'bg-[#073a46] border-teal-400',
    zoom: 'bg-emerald-950 border-emerald-400',
    text: 'bg-amber-950 border-amber-400',
    image: 'bg-purple-950 border-purple-400',
};
const WAVE_COLOR = { video: '#5ec8ee', audio: '#5eead4' };

function Wave({
    peaks,
    bps,
    srcStart,
    srcDur,
    width,
    color,
    type = 'audio',
    volume = 1,
    fadeIn = 0,
    fadeOut = 0,
    speed = 1,
}) {
    const ref = useRef(null);
    useEffect(() => {
        const c = ref.current;
        if (!c || !peaks || !peaks.length) return;
        const parent = c.parentElement;
        const totalH = parent ? Math.max(24, parent.clientHeight) : 56;

        // Video katmanında alt bant yerleşimi: Yüksekliğin %52'si dalgaya ayrılır, üst kısım başlık & thumb için kalır
        const isVideo = type === 'video';
        const ch = isVideo ? Math.max(20, Math.round(totalH * 0.52)) : totalH;
        const topOffset = isVideo ? totalH - ch : 0;

        const cw = clamp(Math.round(width), 8, 16384);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        // HiDPI keskinliği: gerçek ekran pikselinde çiz
        c.width = Math.round(cw * dpr);
        c.height = Math.round(ch * dpr);
        c.style.width = `${cw}px`;
        c.style.height = `${ch}px`;
        c.style.top = `${topOffset}px`;

        const ctx = c.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cw, ch);

        const mid = ch / 2;
        const maxH = (ch / 2) * 0.90;

        const vol = Math.max(0, volume ?? 1);
        const isMuted = vol < 0.01;

        // İnce merkez kılavuz çizgisi
        ctx.strokeStyle = isMuted ? 'rgba(239, 68, 68, 0.40)' : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, mid);
        ctx.lineTo(cw, mid);
        ctx.stroke();

        if (isMuted) {
            // Muted durumu: ses kapalıysa sadece ortada kırmızımsı sessiz kılavuz çizgisi
            ctx.restore();
            return;
        }

        // Barlar: 2px bar, 1px boşluk
        const barW = 2;
        const gap = 1;
        const step = barW + gap; // 3px

        // Normal seviye gradyanı
        const normalGrad = ctx.createLinearGradient(0, mid - maxH, 0, mid + maxH);
        if (color === '#5ec8ee') {
            normalGrad.addColorStop(0, '#38bdf8');
            normalGrad.addColorStop(0.5, '#bae6fd');
            normalGrad.addColorStop(1, '#38bdf8');
        } else {
            normalGrad.addColorStop(0, '#2dd4bf');
            normalGrad.addColorStop(0.5, '#a7f3d0');
            normalGrad.addColorStop(1, '#2dd4bf');
        }

        // 0 dB ve üzeri ses patlama gradyanı (Red Clipping Warning)
        const clipGrad = ctx.createLinearGradient(0, mid - maxH, 0, mid + maxH);
        clipGrad.addColorStop(0, '#ef4444');
        clipGrad.addColorStop(0.2, '#f87171');
        clipGrad.addColorStop(0.5, '#fef08a');
        clipGrad.addColorStop(0.8, '#f87171');
        clipGrad.addColorStop(1, '#ef4444');

        const numPeaks = peaks.length;
        const safeBps = Math.max(1, bps || 40);
        const tlDur = srcDur / Math.max(0.05, speed);

        for (let x = 0; x < cw; x += step) {
            const fracTimeline = x / cw;
            const curTlSec = fracTimeline * tlDur;

            // Fade in / Fade out dalga zayıflatması
            let fadeMult = 1;
            if (fadeIn > 0.01 && curTlSec < fadeIn) {
                fadeMult = Math.max(0, curTlSec / fadeIn);
            } else if (fadeOut > 0.01 && curTlSec > tlDur - fadeOut) {
                fadeMult = Math.max(0, (tlDur - curTlSec) / fadeOut);
            }

            const t0 = srcStart + fracTimeline * srcDur;
            const t1 = srcStart + ((x + barW) / cw) * srcDur;
            const s0 = t0 * safeBps;
            const s1 = t1 * safeBps;
            const i0 = Math.max(0, Math.floor(s0));
            const i1 = Math.min(numPeaks - 1, Math.ceil(s1));

            let m = 0;
            if (i1 > i0) {
                for (let i = i0; i <= i1; i++) {
                    if (peaks[i] > m) m = peaks[i];
                }
            } else {
                // Yakınlaştırıldığında enterpolasyon ile yumuşak geçiş
                const frac = s0 - i0;
                const p0 = peaks[i0] || 0;
                const p1 = peaks[Math.min(numPeaks - 1, i0 + 1)] || 0;
                m = p0 * (1 - frac) + p1 * frac;
            }

            // Ses seviyesi (volume) ve fade çarpanı ile dinamik genlik
            const effectiveM = m * vol * fadeMult;
            const isClipping = effectiveM >= 0.96;

            // Yükseklik: Sessiz yerlerde hafif 2px nokta, sesli yerlerde dinamik yükseklik
            const h = Math.max(2, Math.min(maxH * 2, effectiveM * maxH * 2));

            ctx.fillStyle = isClipping ? clipGrad : normalGrad;

            if (ctx.roundRect) {
                ctx.beginPath();
                ctx.roundRect(x, mid - h / 2, barW, h, Math.min(barW / 2, h / 2));
                ctx.fill();
            } else {
                ctx.fillRect(x, mid - h / 2, barW, h);
            }
        }
        ctx.restore();
    }, [peaks, bps, srcStart, srcDur, width, color, type, volume, fadeIn, fadeOut, speed]);

    return (
        <canvas
            ref={ref}
            className="absolute left-0 pointer-events-none"
            style={type === 'video' ? { bottom: 0 } : { inset: 0 }}
        />
    );
}

function PlayheadLine({ player, px, scrollX }) {
    const t = useSyncExternalStore(player.playhead.subscribe, player.playhead.get);
    const x = HEADER_W + t * px;
    if (x < HEADER_W + (scrollX || 0)) return null;
    return <div style={{ left: x, top: RULER_H }} className="absolute bottom-0 w-px bg-white/70 z-20 pointer-events-none" />;
}
function PlayheadMarker({ player, px }) {
    const t = useSyncExternalStore(player.playhead.subscribe, player.playhead.get);
    return (
        <div style={{ left: t * px }} className="absolute top-0 bottom-0 pointer-events-none z-10">
            <div className="absolute bottom-0 -ml-[5px] w-2.5 h-2.5 bg-white rotate-45 translate-y-1/2 border border-black/80 shadow-sm" />
            <div className="absolute top-0 bottom-0 w-px bg-white/90" />
        </div>
    );
}

export default function Timeline({
    shortcuts = {},
    player, project, media, mediaMap, selected, setSelected, apply, endGroup,
    pxPerSec, setPxPerSec, snap, setSnap, onDropMedia, onDropLibraryItem, onSplit, onMerge, onDelete, onDuplicate, onDetachAudio, onOpenSilenceCut, onAddTrack, onTrackPatch, onDeleteTrack, onReorderTracks,
}) {
    const scrollRef = useRef(null);
    const contentRef = useRef(null);
    const [viewW, setViewW] = useState(1000);
    const [scrollX, setScrollX] = useState(0);
    const [guide, setGuide] = useState(null);
    const [editingTrack, setEditingTrack] = useState(null);
    const [addMenu, setAddMenu] = useState(false);
    const [rubberBand, setRubberBand] = useState(null);

    const projectRef = useRef(project); projectRef.current = project;
    const pxRef = useRef(pxPerSec); pxRef.current = pxPerSec;
    const snapRef = useRef(snap); snapRef.current = snap;
    const selRef = useRef(selected); selRef.current = selected;
    const anchor = useRef(null);

    const selItems = project.items.filter((i) => selected.includes(i.id));
    const canMerge = (selItems.length >= 2) && (selItems.every((i) => i.type === 'video') || selItems.every((i) => i.type === 'audio'));

    const contentEnd = project.items.reduce((m, i) => Math.max(m, itemEnd(i)), 0);
    const totalSec = Math.max(contentEnd + 15, (viewW - HEADER_W) / pxPerSec);
    const contentW = totalSec * pxPerSec;

    /* ---- ölçüler */
    useEffect(() => {
        const el = scrollRef.current;
        const ro = new ResizeObserver(() => setViewW(el.clientWidth));
        ro.observe(el); setViewW(el.clientWidth);
        return () => ro.disconnect();
    }, []);

    useEffect(() => {
        const el = scrollRef.current;
        let raf = 0;
        const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setScrollX(el.scrollLeft)); };
        el.addEventListener('scroll', on, { passive: true });
        return () => { el.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
    }, []);

    /* ---- Ctrl+tekerlek: imleç merkezli zoom */
    useEffect(() => {
        const el = scrollRef.current;
        const onWheel = (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            const rect = contentRef.current.getBoundingClientRect();
            const t = (e.clientX - rect.left - HEADER_W) / pxRef.current;
            anchor.current = { t, offsetX: e.clientX - el.getBoundingClientRect().left };
            setPxPerSec((p) => clamp(p * Math.exp(-e.deltaY * 0.0018), 4, 600));
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [setPxPerSec]);

    useLayoutEffect(() => {
        if (!anchor.current) return;
        const el = scrollRef.current;
        el.scrollLeft = Math.max(0, HEADER_W + anchor.current.t * pxPerSec - anchor.current.offsetX);
        anchor.current = null;
    }, [pxPerSec]);

    /* ---- oynatma sırasında playhead'i takip et */
    useEffect(() => {
        const el = scrollRef.current;
        return player.playhead.subscribe(() => {
            if (!player.playing.get()) return;
            const x = HEADER_W + player.playhead.get() * pxRef.current;
            if (x > el.scrollLeft + el.clientWidth - 50 || x < el.scrollLeft + HEADER_W) el.scrollLeft = Math.max(0, x - HEADER_W - el.clientWidth * 0.3);
        });
    }, [player]);

    /* ---- koordinat yardımcıları */
    const tAt = useCallback((clientX) => {
        const rect = contentRef.current.getBoundingClientRect();
        return (clientX - rect.left - HEADER_W) / pxRef.current;
    }, []);

    const trackAtY = useCallback((clientY) => {
        const rect = contentRef.current.getBoundingClientRect();
        let y = clientY - rect.top - RULER_H;
        for (const tr of projectRef.current.tracks) {
            const h = TRACK_H[tr.type];
            if (y < h) return tr;
            y -= h;
        }
        return null;
    }, []);

    const snapOpts = (ignoreIds = []) => ({ playhead: player.playhead.get(), pxPerSec: pxRef.current, ignoreIds, enabled: snapRef.current });

    /* ---- cetvelde / boş alanda playhead sürükleme */
    const startScrub = (e) => {
        if (e.button !== 0) return;
        blurActive();
        let scrubRaf = null;
        let lastClientX = e.clientX;

        const updateScrub = () => {
            scrubRaf = null;
            const r = snapTime(projectRef.current, Math.max(0, tAt(lastClientX)), { ...snapOpts(), playhead: -1 });
            setGuide(r.guide);
            player.seek(r.t);
        };

        const move = (ev) => {
            lastClientX = ev.clientX;
            if (!scrubRaf) {
                scrubRaf = requestAnimationFrame(updateScrub);
            }
        };

        const up = () => {
            if (scrubRaf) {
                cancelAnimationFrame(scrubRaf);
                scrubRaf = null;
            }
            updateScrub();
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            setGuide(null);
        };

        updateScrub();
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    };

    const laneDown = (e) => {
        if (e.button !== 0) return;
        blurActive();
        e.stopPropagation();
        const startCX = e.clientX, startCY = e.clientY;
        const cRect = contentRef.current.getBoundingClientRect();
        const scrollEl = scrollRef.current;
        const scrollStart = scrollEl.scrollLeft;
        let isDrag = false;

        const move = (ev) => {
            if (!isDrag && Math.hypot(ev.clientX - startCX, ev.clientY - startCY) < 5) return;
            isDrag = true;
            const scrollDelta = scrollEl.scrollLeft - scrollStart;
            const x1 = startCX - cRect.left + scrollDelta;
            const y1 = startCY - cRect.top;
            const x2 = ev.clientX - cRect.left + (scrollEl.scrollLeft - scrollStart);
            const y2 = ev.clientY - cRect.top;
            setRubberBand({ x1, y1, x2, y2 });

            const proj = projectRef.current;
            const px = pxRef.current;
            const rL = Math.min(x1, x2) - HEADER_W;
            const rR = Math.max(x1, x2) - HEADER_W;
            const rT = Math.min(y1, y2) - RULER_H;
            const rB = Math.max(y1, y2) - RULER_H;

            let top = 0;
            const hit = [];
            for (const tr of proj.tracks) {
                const h = TRACK_H[tr.type];
                if (rB > top && rT < top + h) {
                    proj.items.filter(i => i.trackId === tr.id).forEach(it => {
                        const itL = it.timelineStart * px;
                        const itR = itL + it.duration * px;
                        if (itR > rL && itL < rR) hit.push(it.id);
                    });
                }
                top += h;
            }
            const base = (ev.shiftKey || ev.ctrlKey || ev.metaKey) ? selRef.current : [];
            setSelected([...new Set([...base, ...hit])]);
        };

        const up = (ev) => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            setRubberBand(null);
            if (!isDrag) {
                if (!(ev.shiftKey || ev.ctrlKey || ev.metaKey)) setSelected([]);
                const r = snapTime(projectRef.current, Math.max(0, tAt(ev.clientX)), { ...snapOpts(), playhead: -1 });
                player.seek(r.t);
            }
        };

        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    };

    /* ---- klip etkileşimleri */
    const clipDown = (e, item, mode) => {
        if (e.button !== 0) return;
        blurActive();
        e.stopPropagation(); e.preventDefault();
        const tr = trackOf(projectRef.current, item.trackId);
        const multi = e.shiftKey || e.ctrlKey || e.metaKey;
        let sel = selRef.current;
        if (mode === 'move') {
            if (multi) sel = sel.includes(item.id) ? sel.filter((i) => i !== item.id) : [...sel, item.id];
            else if (!sel.includes(item.id)) sel = [item.id];
        } else sel = [item.id];
        setSelected(sel);
        if (tr?.locked) return;

        const grp = newGesture();
        const startX = e.clientX, startY = e.clientY;
        const proj0 = projectRef.current;
        const origins = new Map(proj0.items.filter((i) => sel.includes(i.id)).map((i) => [i.id, { start: i.timelineStart, trackId: i.trackId }]));
        const anchorStart = item.timelineStart;
        const grab = tAt(e.clientX) - item.timelineStart;
        let moved = false;

        const move = (ev) => {
            if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 3) return;
            moved = true;
            const proj = projectRef.current;
            const t = tAt(ev.clientX);

            if (mode === 'move') {
                const sr = snapRange(proj, Math.max(0, t - grab), item.duration, snapOpts([...origins.keys()]));
                setGuide(sr.guide);
                let delta = sr.start - anchorStart;
                const minStart = Math.min(...[...origins.values()].map((o) => o.start));
                if (minStart + delta < 0) delta = -minStart;
                const hovered = origins.size === 1 ? trackAtY(ev.clientY) : null;
                const newTrack = hovered && canDropOn(item.type, hovered) ? hovered.id : null;
                apply((p) => ({
                    ...p,
                    items: p.items.map((i) => {
                        const o = origins.get(i.id);
                        if (!o) return i;
                        return { ...i, timelineStart: Math.max(0, o.start + delta), trackId: i.id === item.id && newTrack ? newTrack : i.trackId };
                    }),
                }), grp, 1e9);
            } else {
                const s = snapTime(proj, Math.max(0, t), snapOpts([item.id]));
                setGuide(s.guide);
                const cur = proj.items.find((i) => i.id === item.id);
                if (!cur) return;
                const mdur = mediaMap.get(cur.mediaId)?.duration;
                const patch = mode === 'trim-l' ? trimLeftPatch(cur, s.t) : trimRightPatch(cur, s.t, mdur);
                apply((p) => ({ ...p, items: p.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)) }), grp, 1e9);
            }
        };
        const up = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
            setGuide(null); endGroup();
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };

    /* ---- medya havuzundan veya kütüphaneden bırakma */
    const laneDrop = (e, tr) => {
        const libRaw = e.dataTransfer.getData('application/x-wispflow-lib-item');
        if (libRaw) {
            e.preventDefault();
            try {
                const libItem = JSON.parse(libRaw);
                if (libItem && onDropLibraryItem) {
                    onDropLibraryItem(libItem, tr.id, Math.max(0, tAt(e.clientX)));
                    return;
                }
            } catch (_) {}
        }
        const id = e.dataTransfer.getData('application/x-wispflow-media') || e.dataTransfer.getData('application/x-wispcut-media');
        if (!id) return;
        e.preventDefault();
        onDropMedia(id, tr.id, Math.max(0, tAt(e.clientX)));
    };

    /* ---- cetvel çizgileri */
    const major = niceStep(84 / pxPerSec);
    const div = MINOR_DIV[major] || 5;
    const minorStep = major / div;
    const tFrom = Math.max(0, (scrollX - HEADER_W) / pxPerSec - major), tTo = (scrollX + viewW - HEADER_W) / pxPerSec + major;
    const ticks = [];
    for (let k = Math.floor(tFrom / minorStep); k <= Math.ceil(tTo / minorStep); k++) {
        if (k < 0) continue;
        ticks.push({ t: k * minorStep, major: k % div === 0 });
    }

    const zoomV = (Math.log(pxPerSec / 4) / Math.log(150)) * 100;
    const fit = () => setPxPerSec(clamp((viewW - HEADER_W - 60) / Math.max(1, contentEnd), 4, 600));

    return (
        <div className="flex flex-col h-full min-h-0">
            {/* araç çubuğu */}
            <div className="h-10 bg-[#0d0e13] border-b border-[#1b1c23] px-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1.5 relative">
                    <div className="relative">
                        <Btn tone="cyan" onClick={() => setAddMenu((v) => !v)}><Plus size={13} /> Katman</Btn>
                        {addMenu && (
                            <div className="absolute left-0 top-9 z-50 bg-[#14151e] border border-[#3a3a3a] rounded-lg shadow-2xl p-1 w-44" onMouseLeave={() => setAddMenu(false)}>
                                {[['video', 'Video katmanı', Film], ['audio', 'Ses katmanı', Music2], ['overlay', 'FX / Metin katmanı', Sparkles]].map(([ty, label, Ic]) => (
                                    <button key={ty} onClick={() => { onAddTrack(ty); setAddMenu(false); }} className="w-full flex items-center gap-2 text-xs text-slate-200 hover:bg-slate-700 rounded px-2 py-1.5 cursor-pointer"><Ic size={12} /> {label}</button>
                                ))}
                            </div>
                        )}
                    </div>
                    <Btn tone="amber" onClick={onSplit} title={`Böl (${shortcuts?.split || 'S'})`}><Scissors size={12} /> Böl</Btn>
                    {(() => {
                        const selIt = selected.length === 1 ? project.items.find((i) => i.id === selected[0]) : null;
                        const canSilenceCut = selIt && (selIt.type === 'video' || selIt.type === 'audio');
                        if (!canSilenceCut || !onOpenSilenceCut) return null;
                        return (
                            <Btn tone="amber" onClick={onOpenSilenceCut} title="Seçili klibin sessizlik ve duraksamalarını otomatik kesip kapatır (Jump-Cut)">
                                <Scissors size={12} className="text-amber-400" /> Sessizlik Kesici
                            </Btn>
                        );
                    })()}
                    {(() => {
                        const selIt = selected.length === 1 ? project.items.find((i) => i.id === selected[0]) : null;
                        const canDetach = selIt && selIt.type === 'video' && (selIt.volume ?? 1) > 0 && mediaMap.get(selIt.mediaId)?.hasAudio;
                        if (!canDetach || !onDetachAudio) return null;
                        return (
                            <Btn tone="purple" onClick={onDetachAudio} title="Videonun sesini bağımsız ses katmanına ayır">
                                <Volume2 size={12} /> Sesi Ayır
                            </Btn>
                        );
                    })()}
                    {canMerge && onMerge && (
                        <Btn tone="cyan" onClick={() => onMerge(selected)} title={`Klipleri Birleştir (${shortcuts?.merge || 'Ctrl+M'})`}><Sparkles size={12} /> Birleştir</Btn>
                    )}
                    <Btn tone="slate" onClick={onDuplicate} title={`Çoğalt (${shortcuts?.duplicate || 'Ctrl+D'})`}><Copy size={12} /> Çoğalt</Btn>
                    <Btn tone="rose" onClick={() => onDelete(false)} title={`Sil (${shortcuts?.delete || 'Delete'}) · ${shortcuts?.rippleDelete || 'Shift+Delete'}: boşluğu kapat`}><Trash2 size={12} /> Sil</Btn>
                    <div className="h-4 w-px bg-[#333333] mx-1" />
                    <Btn active={snap} onClick={() => setSnap(!snap)} title="Mıknatıs"><Magnet size={12} /> Snap {snap ? 'AÇIK' : 'KAPALI'}</Btn>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <button onClick={() => setPxPerSec((p) => clamp(p / 1.4, 4, 600))} className="w-6 h-6 bg-[#14151c] hover:bg-[#1f212c] border border-[#232532] rounded flex items-center justify-center cursor-pointer text-slate-300 hover:text-white"><ZoomOut size={13} /></button>
                    <input type="range" min="0" max="100" step="0.5" value={zoomV} onChange={(e) => setPxPerSec(4 * Math.pow(150, Number(e.target.value) / 100))} className="w-28 accent-slate-200 cursor-pointer" />
                    <button onClick={() => setPxPerSec((p) => clamp(p * 1.4, 4, 600))} className="w-6 h-6 bg-[#14151c] hover:bg-[#1f212c] border border-[#232532] rounded flex items-center justify-center cursor-pointer text-slate-300 hover:text-white"><ZoomIn size={13} /></button>
                    <button onClick={fit} title="Sığdır" className="w-6 h-6 bg-[#14151c] hover:bg-[#1f212c] border border-[#232532] rounded flex items-center justify-center cursor-pointer text-slate-300 hover:text-white"><Maximize2 size={12} /></button>
                    <span className="font-mono text-[#c4b5fd] font-bold w-20 text-right whitespace-nowrap">{Math.round(pxPerSec)} px/sn</span>
                </div>
            </div>

            {/* kaydırılabilir alan */}
            <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto bg-[#0b0c10] relative">
                <div ref={contentRef} className="relative select-none" style={{ width: HEADER_W + contentW, minHeight: '100%' }}>
                    {/* cetvel */}
                    <div className="sticky top-0 z-30 flex bg-[#0d0e13] border-b border-[#1b1c23]" style={{ height: RULER_H }}>
                        <div style={{ width: HEADER_W }} className="sticky left-0 z-40 shrink-0 bg-[#0a0b0e] border-r border-[#1b1c23] px-3 flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase shadow-none">
                            <Layers size={11} className="text-[#a78bfa]" /> Katmanlar
                        </div>
                        <div className="relative flex-1 cursor-ew-resize overflow-hidden" onPointerDown={startScrub}>
                            {ticks.map((tk) => (
                                <div key={tk.t} style={{ left: tk.t * pxPerSec }} className={`absolute bottom-0 border-l pointer-events-none ${tk.major ? 'border-slate-500 top-0' : 'border-[#3a3a3a] top-[60%]'}`}>
                                    {tk.major && <span className="absolute top-1 left-1 text-[9px] font-mono text-slate-400 whitespace-nowrap">{fmtTime(tk.t, major < 1)}</span>}
                                </div>
                            ))}
                            <PlayheadMarker player={player} px={pxPerSec} />
                        </div>
                    </div>

                    {/* katmanlar */}
                    {project.tracks.map((tr, index) => {
                        const h = TRACK_H[tr.type];
                        const items = project.items.filter((i) => i.trackId === tr.id);
                        return (
                            <div key={tr.id} className="flex border-b border-[#252836]/60" style={{ height: h }}>
                                <div
                                    style={{ width: HEADER_W }}
                                    draggable={editingTrack !== tr.id}
                                    onDragStart={(e) => {
                                        e.dataTransfer.setData('application/x-wispflow-track', String(index));
                                        e.dataTransfer.effectAllowed = 'move';
                                    }}
                                    onDragOver={(e) => {
                                        if (e.dataTransfer.types.includes('application/x-wispflow-track')) e.preventDefault();
                                    }}
                                    onDrop={(e) => {
                                        const srcStr = e.dataTransfer.getData('application/x-wispflow-track');
                                        if (srcStr !== '') {
                                            e.preventDefault();
                                            const srcIdx = parseInt(srcStr, 10);
                                            if (!isNaN(srcIdx) && srcIdx !== index && onReorderTracks) {
                                                onReorderTracks(srcIdx, index);
                                            }
                                        }
                                    }}
                                    className="sticky left-0 z-30 shrink-0 bg-[#0f1016] border-r-2 border-[#252836] px-2 flex items-center justify-between gap-1 group shadow-[4px_0_15px_rgba(0,0,0,0.6)] select-none"
                                >
                                    <div className="flex items-center gap-1 min-w-0 flex-1">
                                        <div title="Sürükleyerek katman sırasını değiştir" className="cursor-grab text-slate-600 hover:text-slate-200 shrink-0 opacity-40 group-hover:opacity-100 transition">
                                            <GripVertical size={12} />
                                        </div>
                                        {editingTrack === tr.id ? (
                                            <input
                                                autoFocus defaultValue={tr.name}
                                                onBlur={(e) => { onTrackPatch(tr.id, { name: e.target.value.trim() || tr.name }); setEditingTrack(null); }}
                                                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditingTrack(null); }}
                                                className="w-full bg-[#0b0c10] border border-slate-400 rounded px-1.5 py-0.5 text-[11px] text-white outline-none"
                                            />
                                        ) : (
                                            <span onDoubleClick={() => setEditingTrack(tr.id)} title="Yeniden adlandırmak için çift tıkla" className={`text-[11px] font-semibold truncate ${tr.visible ? 'text-slate-200' : 'text-slate-600 line-through'}`}>{tr.name}</span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                            title="Yukarı Taşı"
                                            disabled={index === 0}
                                            onClick={() => onReorderTracks && onReorderTracks(index, index - 1)}
                                            className={`p-0.5 cursor-pointer text-slate-500 hover:text-slate-200 opacity-0 group-hover:opacity-100 transition ${index === 0 ? 'invisible' : ''}`}
                                        >
                                            <ChevronUp size={11} />
                                        </button>
                                        <button
                                            title="Aşağı Taşı"
                                            disabled={index === project.tracks.length - 1}
                                            onClick={() => onReorderTracks && onReorderTracks(index, index + 1)}
                                            className={`p-0.5 cursor-pointer text-slate-500 hover:text-slate-200 opacity-0 group-hover:opacity-100 transition ${index === project.tracks.length - 1 ? 'invisible' : ''}`}
                                        >
                                            <ChevronDown size={11} />
                                        </button>
                                        <button title={tr.type === 'audio' ? 'Sessize al' : 'Göster/Gizle'} onClick={() => onTrackPatch(tr.id, { visible: !tr.visible })} className={`cursor-pointer ${tr.visible ? 'text-slate-200' : 'text-slate-600'}`}>{tr.visible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
                                        <button title="Kilitle" onClick={() => onTrackPatch(tr.id, { locked: !tr.locked })} className={`cursor-pointer ${tr.locked ? 'text-amber-400' : 'text-slate-600'}`}>{tr.locked ? <Lock size={12} /> : <Unlock size={12} />}</button>
                                        <button title="Katmanı sil" onClick={() => onDeleteTrack(tr.id)} className="cursor-pointer text-slate-700 hover:text-rose-400 opacity-0 group-hover:opacity-100"><X size={12} /></button>
                                    </div>
                                </div>
                                <div
                                    className={`relative flex-1 ${tr.visible ? 'bg-[#0a0d18]' : 'bg-[#0a0d18] opacity-50'}`}
                                    onPointerDown={laneDown}
                                    onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-wispflow-media') || e.dataTransfer.types.includes('application/x-wispcut-media') || e.dataTransfer.types.includes('application/x-wispflow-lib-item')) e.preventDefault(); }}
                                    onDrop={(e) => laneDrop(e, tr)}
                                >
                                    {items.map((item) => {
                                        const m = mediaMap.get(item.mediaId);
                                        const w = Math.max(3, item.duration * pxPerSec);
                                        const isSel = selected.includes(item.id);
                                        const wave = (item.type === 'video' || item.type === 'audio') && m?.peaks;
                                        return (
                                            <div
                                                key={item.id}
                                                onPointerDown={(e) => clipDown(e, item, 'move')}
                                                style={{ left: item.timelineStart * pxPerSec, width: w }}
                                                className={`absolute top-1 bottom-1 rounded-md border overflow-hidden text-[10px] font-medium ${CLIP_STYLE[item.type]} ${tr.locked ? 'cursor-not-allowed opacity-70' : 'cursor-grab'} ${m?.missing ? 'bg-rose-950 border-rose-500' : ''} ${isSel ? 'ring-2 ring-white z-20 brightness-125' : 'z-10'}`}
                                            >
                                                {item.type === 'video' && m?.thumb && w > 90 && <img src={m.thumb} alt="" draggable={false} className="absolute left-0 top-0 h-full w-14 object-cover opacity-70 pointer-events-none" />}
                                                {item.type === 'image' && m?.url && w > 40 && <img src={m.url} alt="" draggable={false} className="absolute left-0 top-0 h-full w-10 object-cover opacity-70 pointer-events-none" />}
                                                {/* Video katmanı için alt ses bandı arka planı */}
                                                {item.type === 'video' && wave && (
                                                    <div className="absolute inset-x-0 bottom-0 h-[52%] bg-black/40 border-t border-white/5 pointer-events-none" />
                                                )}
                                                {/* Dalga yüklenirken yumuşak nabız animasyonu */}
                                                {((item.type === 'video' && m?.hasAudio) || item.type === 'audio') && !m?.peaks && (
                                                    <div className="absolute inset-x-0 bottom-2.5 h-1 bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent animate-pulse pointer-events-none" title="Ses dalgası taranıyor..." />
                                                )}
                                                {wave && (
                                                    <Wave
                                                        peaks={m.peaks}
                                                        bps={m.barsPerSec}
                                                        srcStart={item.sourceStart || 0}
                                                        srcDur={item.duration * (item.speed || 1)}
                                                        width={w}
                                                        color={WAVE_COLOR[item.type]}
                                                        type={item.type}
                                                        volume={item.volume ?? 1}
                                                        fadeIn={item.fadeIn || 0}
                                                        fadeOut={item.fadeOut || 0}
                                                        speed={item.speed || 1}
                                                    />
                                                )}
                                                {item.fadeIn > 0 && (
                                                    <div
                                                        className="absolute left-0 top-0 bottom-0 pointer-events-none z-[12]"
                                                        style={{
                                                            width: Math.min(w, item.fadeIn * pxPerSec),
                                                            background: 'linear-gradient(to right, rgba(0,0,0,0.85), transparent)',
                                                            borderRight: '1px dashed rgba(255,255,255,0.4)',
                                                        }}
                                                        title={`Solarak Başla (${item.fadeIn}s)`}
                                                    />
                                                )}
                                                {item.fadeOut > 0 && (
                                                    <div
                                                        className="absolute right-0 top-0 bottom-0 pointer-events-none z-[12]"
                                                        style={{
                                                            width: Math.min(w, item.fadeOut * pxPerSec),
                                                            background: 'linear-gradient(to left, rgba(0,0,0,0.85), transparent)',
                                                            borderLeft: '1px dashed rgba(255,255,255,0.4)',
                                                        }}
                                                        title={`Solarak Bitir (${item.fadeOut}s)`}
                                                    />
                                                )}
                                                <span className="absolute left-2.5 right-2 top-0.5 truncate text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] pointer-events-none"
                                                    style={{ paddingLeft: item.type === 'video' && m?.thumb && w > 90 ? 52 : item.type === 'image' && w > 40 ? 36 : 0 }}>
                                                    {item.type === 'text' ? `${item.text}` : item.type === 'zoom' ? 'PIP Büyüteç' : item.name}
                                                    {item.speed && item.speed !== 1 ? <b className="ml-1.5 text-amber-300">{item.speed}×</b> : null}
                                                </span>
                                                {!tr.locked && (
                                                    <>
                                                        <div onPointerDown={(e) => clipDown(e, item, 'trim-l')} className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/30 hover:bg-white z-10" />
                                                        <div onPointerDown={(e) => clipDown(e, item, 'trim-r')} className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/30 hover:bg-white z-10" />
                                                    </>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}

                    {guide !== null && (HEADER_W + guide * pxPerSec >= HEADER_W + (scrollX || 0)) && <div style={{ left: HEADER_W + guide * pxPerSec, top: RULER_H }} className="absolute bottom-0 w-px bg-[#a78bfa] z-20 pointer-events-none" />}
                    {rubberBand && (
                        <div className="absolute pointer-events-none z-[28] border border-slate-400 bg-white/5" style={{
                            left: Math.min(rubberBand.x1, rubberBand.x2),
                            top: Math.min(rubberBand.y1, rubberBand.y2),
                            width: Math.abs(rubberBand.x2 - rubberBand.x1),
                            height: Math.abs(rubberBand.y2 - rubberBand.y1),
                        }} />
                    )}
                    <PlayheadLine player={player} px={pxPerSec} scrollX={scrollX} />
                </div>
            </div>
        </div>
    );
}
