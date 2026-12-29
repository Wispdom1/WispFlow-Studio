import React, { useEffect, useMemo, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { buildProgram, orderedOverlays, isActiveAt, isOverlayType, programSize, patchItem, patchSettings, activeVideoItemsAt, normalizeFormat, OUTPUT_SIZES } from '../lib/project.js';
import { PREVIEW_OUT, overlayScale, pipGeometry, camGeometry, coverRect, evenInt, fitSize } from '../lib/layout.js';
import { measureText, imageBox } from '../lib/textRaster.js';
import { startDrag, newGesture, clamp, fmtTime } from '../lib/util.js';
import { useFit } from './ui.jsx';
import { RotateCw, Target, Maximize2, Minimize2, Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, X } from 'lucide-react';

function useActiveKey(player, project) {
    const get = useCallback(() => {
        const t = player.playhead.get();
        return orderedOverlays(project).filter((it) => isActiveAt(it, t)).map((i) => i.id).join(',');
    }, [player, project]);
    return useSyncExternalStore(player.playhead.subscribe, get);
}

function useProgramSize(project, mediaMap) {
    return useMemo(() => programSize(buildProgram(project), mediaMap), [project, mediaMap]);
}

const Handle = ({ onPointerDown, cls = '', color = 'bg-[#D4B87A]' }) => (
    <div
        onPointerDown={onPointerDown}
        className={`absolute w-3.5 h-3.5 ${color} border-2 border-black rounded-sm cursor-se-resize -bottom-2 -right-2 z-10 ${cls}`}
    />
);

/* ====================================================================== ÇIKTI MONİTÖRÜ */
export function OutputMonitor({ player, project, mediaMap, selected, setSelected, apply, endGroup, safeZone, isFullscreen = false, onToggleFullscreen }) {
    const fmt = project.settings.outputFormat;
    const settings = project.settings;
    const normFmt = normalizeFormat(fmt);
    const [cinemaRes, setCinemaRes] = useState('1080p');
    const [clarityBoost, setClarityBoost] = useState(false);
    const sizes = (OUTPUT_SIZES[cinemaRes] && OUTPUT_SIZES[cinemaRes][normFmt]) || (OUTPUT_SIZES['1080p'] && OUTPUT_SIZES['1080p'][normFmt]) || [1920, 1080];
    const [OW, OH] = sizes;
    const [boxRef, size] = useFit(OW / OH);
    const canvasRef = useRef(null);
    useEffect(() => { player.attachOut(canvasRef.current); return () => player.attachOut(null); }, [player]);
    useEffect(() => {
        player.setCinemaMode(isFullscreen, cinemaRes, clarityBoost);
    }, [isFullscreen, cinemaRes, clarityBoost, player]);
    useEffect(() => { player.invalidate(); }, [size.w, size.h, fmt, isFullscreen, cinemaRes, clarityBoost, player]);

    useActiveKey(player, project);
    const { w: SW, h: SH } = useProgramSize(project, mediaMap);
    const t = player.playhead.get();
    const active = orderedOverlays(project).filter((it) => isActiveAt(it, t));
    const selVideo = selected.length ? project.items.find((i) => selected.includes(i.id) && i.type === 'video') : null;
    const activeVideo = selVideo || project.items.find((i) => i.type === 'video' && isActiveAt(i, t));
    const isVideoSel = activeVideo && selected.includes(activeVideo.id);

    const scale = overlayScale(OW, fmt);
    const f = size.w / OW;
    const [snapGuides, setSnapGuides] = useState({ x: false, y: false });
    const curT = useSyncExternalStore(player.playhead.subscribe, player.playhead.get);
    const isPlaying = useSyncExternalStore(player.playing.subscribe, player.playing.get);
    const [showHud, setShowHud] = useState(true);
    const hudTimeoutRef = useRef(null);

    const handleMouseMove = useCallback(() => {
        if (!isFullscreen) return;
        setShowHud(true);
        if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
        hudTimeoutRef.current = setTimeout(() => {
            setShowHud(false);
        }, 3000);
    }, [isFullscreen]);

    useEffect(() => {
        return () => {
            if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
        };
    }, []);

    const gestureMove = (e, item, onFrame, onEndExtra) => {
        setSelected([item.id]);
        const grp = newGesture();
        const start = { ...item };
        startDrag(e, (dx, dy) => apply((p) => patchItem(p, item.id, onFrame(start, dx, dy)), grp, 1e9), () => {
            endGroup();
            onEndExtra && onEndExtra();
        });
    };

    // Video klip için CapCut kutu koordinatları
    let vBox = null;
    if (activeVideo && size.w > 0) {
        const vm = mediaMap.get(activeVideo.mediaId);
        const curSW = vm?.width || SW;
        const curSH = vm?.height || SH;
        const srcA = curSW / Math.max(1, curSH);
        const fit = fitSize(srcA, OW, OH);
        const baseW = fit.w;
        const baseH = fit.h;
        const vs = activeVideo.videoScale ?? 1.0;
        const vx = activeVideo.videoX ?? 0.5;
        const vy = activeVideo.videoY ?? 0.5;
        const vr = activeVideo.videoRot ?? 0;

        const dw = baseW * vs * f;
        const dh = baseH * vs * f;
        const cx = (vx === 0.5) ? (size.w / 2) : (vx * size.w);
        const cy = (vy === 0.5) ? (size.h / 2) : (vy * size.h);
        vBox = {
            left: cx - dw / 2,
            top: cy - dh / 2,
            width: dw,
            height: dh,
            rot: vr,
            item: activeVideo
        };
    }

    return (
        <div
            ref={boxRef}
            onMouseMove={handleMouseMove}
            className={isFullscreen
                ? "fixed inset-0 z-[9999] bg-black/98 backdrop-blur-md flex flex-col items-center justify-center p-0 select-none animate-in fade-in duration-200"
                : "flex-1 min-h-0 min-w-0 flex items-center justify-center p-2"
            }
        >
            <div
                className={isFullscreen
                    ? "relative bg-black overflow-hidden shadow-2xl select-none flex items-center justify-center"
                    : "relative bg-[#0d0d12] rounded-2xl overflow-hidden border border-[#383838] shadow-[0_20px_60px_rgba(0,0,0,0.9)] select-none"
                }
                style={{ width: size.w, height: size.h }}
                onDoubleClick={() => onToggleFullscreen && onToggleFullscreen()}
                onPointerDown={(e) => {
                    if (!isFullscreen && e.target === canvasRef.current && activeVideo) {
                        setSelected([activeVideo.id]);
                    }
                }}
            >
                <canvas ref={canvasRef} data-cinema={isFullscreen ? "true" : "false"} data-res={cinemaRes} data-clarity={clarityBoost ? "true" : "false"} className="block w-full h-full" />

                {/* Manyetik Kılavuz Çizgileri (Merkez Snap Guides) */}
                {snapGuides.x && (
                    <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-sky-400 z-30 pointer-events-none" />
                )}
                {snapGuides.y && (
                    <div className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-sky-400 z-30 pointer-events-none" />
                )}

                {safeZone && (fmt === 'vertical' || fmt === '9:16') && (
                    <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute left-0 right-0 top-0 border-b border-dashed border-rose-400/60 bg-rose-500/10" style={{ height: '13%' }} />
                        <div className="absolute left-0 bottom-0 border-t border-dashed border-rose-400/60 bg-rose-500/10" style={{ height: '22%', right: '16%' }} />
                        <div className="absolute bottom-0 right-0 border-l border-t border-dashed border-rose-400/60 bg-rose-500/10" style={{ height: '40%', width: '16%' }} />
                    </div>
                )}

                {/* CAPCUT TARZI VİDEO SEÇİM & DÖNÜŞTÜRME KUTUSU */}
                {!isFullscreen && isVideoSel && vBox && (
                    <div
                        style={{
                            left: vBox.left,
                            top: vBox.top,
                            width: vBox.width,
                            height: vBox.height,
                            transform: `rotate(${vBox.rot}deg)`,
                        }}
                        onPointerDown={(e) => gestureMove(e, vBox.item, (s, dx, dy) => {
                            let newX = (s.videoX ?? 0.5) + dx / size.w;
                            let newY = (s.videoY ?? 0.5) + dy / size.h;
                            let snX = false;
                            let snY = false;
                            // Manyetik merkez yakalama (Snap to Center X: 0.5, Y: 0.5)
                            if (Math.abs(newX - 0.5) < 0.035) {
                                newX = 0.5;
                                snX = true;
                            }
                            if (Math.abs(newY - 0.5) < 0.035) {
                                newY = 0.5;
                                snY = true;
                            }
                            setSnapGuides({ x: snX, y: snY });
                            return {
                                videoX: clamp(newX, -0.3, 1.3),
                                videoY: clamp(newY, -0.3, 1.3),
                            };
                        }, () => setSnapGuides({ x: false, y: false }))}
                        className="absolute cursor-move border border-white/90 shadow-[0_0_12px_rgba(0,0,0,0.6)] group z-20"
                    >
                        {/* Hızlı Merkeze Sabitle / Sıfırla Butonu */}
                        <button
                            onPointerDown={(e) => {
                                e.stopPropagation();
                                apply((p) => patchItem(p, vBox.item.id, { videoX: 0.5, videoY: 0.5, videoScale: 1.0, videoRot: 0 }));
                            }}
                            title="Konum ve boyutu varsayılana sabitle (merkezle)"
                            className="absolute -top-7 left-1/2 -translate-x-1/2 bg-[#14141e]/95 hover:bg-[#C8A96E] hover:text-black text-[10px] text-slate-200 font-bold px-2.5 py-0.5 rounded-full border border-white/40 shadow-xl cursor-pointer whitespace-nowrap z-30 transition flex items-center gap-1"
                        >
                            <Target size={11} className="text-amber-400" /> Merkeze Sabitle
                        </button>

                        {/* 4 Köşede Yuvarlak Tutamaçlar (CapCut style) */}
                        {['tl', 'tr', 'bl', 'br'].map((corner) => {
                            const isRight = corner.includes('r');
                            const isBottom = corner.includes('b');
                            return (
                                <div
                                    key={corner}
                                    style={{
                                        left: isRight ? 'auto' : -6,
                                        right: isRight ? -6 : 'auto',
                                        top: isBottom ? 'auto' : -6,
                                        bottom: isBottom ? -6 : 'auto',
                                    }}
                                    onPointerDown={(e) => gestureMove(e, vBox.item, (s, dx) => {
                                        const mult = isRight ? 1 : -1;
                                        const deltaScale = (dx * mult / size.w) * 2;
                                        let newScale = (s.videoScale ?? 1.0) + deltaScale;
                                        if (Math.abs(newScale - 1.0) < 0.045) newScale = 1.0;
                                        else if (Math.abs(newScale - 1.5) < 0.04) newScale = 1.5;
                                        else if (Math.abs(newScale - 2.0) < 0.04) newScale = 2.0;
                                        return { videoScale: clamp(newScale, 0.1, 4.0) };
                                    }, () => setSnapGuides({ x: false, y: false }))}
                                    className="absolute w-3.5 h-3.5 bg-white border-2 border-black rounded-full cursor-nwse-resize shadow-md hover:scale-125 transition-transform"
                                />
                            );
                        })}

                        {/* Döndürme Tutamacı (Alt Merkezde) */}
                        <div
                            onPointerDown={(e) => gestureMove(e, vBox.item, (s, dx) => {
                                let newRot = Math.round((s.videoRot ?? 0) + dx * 0.6);
                                if (Math.abs(newRot) < 5) newRot = 0;
                                else if (Math.abs(newRot - 90) < 5) newRot = 90;
                                else if (Math.abs(newRot + 90) < 5) newRot = -90;
                                else if (Math.abs(Math.abs(newRot) - 180) < 5) newRot = 180;
                                return { videoRot: clamp(newRot, -180, 180) };
                            }, () => setSnapGuides({ x: false, y: false }))}
                            className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-5 h-5 bg-[#2a2a2a] border border-white/80 rounded-full flex items-center justify-center cursor-ew-resize hover:bg-[#C8A96E] hover:text-black text-white shadow-lg"
                            title="Döndür (Sürükle)"
                        >
                            <RotateCw size={10} />
                        </div>
                    </div>
                )}

                {/* OVERLAY KATMANLARI (METİN, GÖRSEL, PIP) */}
                {!isFullscreen && size.w > 0 && active.map((it) => {
                    const sel = selected.includes(it.id);
                    const ring = sel ? 'border-2 border-white' : 'border border-transparent hover:border-white/50';

                    if (it.type === 'zoom') {
                        const g = pipGeometry(it, OW, OH, SW, SH);
                        return (
                            <div key={it.id}
                                onPointerDown={(e) => gestureMove(e, it, (s, dx, dy) => ({ outBox: { ...s.outBox, x: clamp(s.outBox.x + dx / size.w, 0, 1), y: clamp(s.outBox.y + dy / size.h, 0, 1) } }))}
                                style={{ left: g.dst.x * f, top: g.dst.y * f, width: g.dst.w * f, height: g.dst.h * f }}
                                className={`absolute cursor-move ${ring} z-20`}>
                                {sel && <Handle onPointerDown={(e) => gestureMove(e, it, (s, dx) => ({ outBox: { ...s.outBox, w: clamp(s.outBox.w + dx / size.w, 0.08, 1) } }))} />}
                            </div>
                        );
                    }

                    let w, h;
                    if (it.type === 'text') { const m = measureText(it, scale); w = m.w; h = m.h; }
                    else { const img = player.getImage(it); const b = imageBox(it, img, OW); w = b.w; h = img ? b.h : b.w * 0.6; }
                    const style = { left: it.x * size.w - (w * f) / 2, top: it.y * size.h - (h * f) / 2, width: w * f, height: h * f, transform: `rotate(${it.rotation || 0}deg)` };

                    return (
                        <div key={it.id}
                            onPointerDown={(e) => gestureMove(e, it, (s, dx, dy) => {
                                let nx = s.x + dx / size.w;
                                let ny = s.y + dy / size.h;
                                let snX = false;
                                let snY = false;
                                if (Math.abs(nx - 0.5) < 0.035) { nx = 0.5; snX = true; }
                                if (Math.abs(ny - 0.5) < 0.035) { ny = 0.5; snY = true; }
                                setSnapGuides({ x: snX, y: snY });
                                return { x: clamp(nx, 0, 1), y: clamp(ny, 0, 1) };
                            }, () => setSnapGuides({ x: false, y: false }))}
                            style={style} className={`absolute cursor-move ${ring} z-20`}>
                            {sel && (
                                <Handle onPointerDown={(e) => gestureMove(e, it, (s, dx) => {
                                    const nw = Math.max(8, w + (2 * dx) / f);
                                    return it.type === 'text'
                                        ? { fontSize: clamp(Math.round(s.fontSize * (nw / w)), 10, 400) }
                                        : { width: clamp(nw / OW, 0.03, 1.5) };
                                })} />
                            )}
                        </div>
                    );
                })}

                {/* TAM EKRAN SİNEMA MODU: ÜST BİLGİ VE ÇIKIŞ BARI */}
                {isFullscreen && (
                    <div className={`absolute top-5 left-6 right-6 flex items-center justify-between z-50 transition-opacity duration-300 pointer-events-auto ${showHud ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                        <div className="flex items-center gap-2 bg-[#0e1017]/85 backdrop-blur-md border border-white/10 px-3.5 py-1.5 rounded-full shadow-2xl">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="text-xs font-bold text-white tracking-wide">Sinema Önizleme</span>
                            <span className="text-[10px] font-mono text-purple-300 bg-purple-950/60 border border-purple-800/40 px-2 py-0.5 rounded-full">{normFmt}</span>
                            <span className="text-[10px] font-mono text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full hidden sm:inline-block">
                                {SW && SH ? `${SW}×${SH}` : '1080p'} ➔ {cinemaRes} ({OW}×{OH})
                            </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                            {/* Akıllı Süper Netlik (Clarity Boost) */}
                            <button
                                onClick={() => setClarityBoost((v) => !v)}
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                    clarityBoost || cinemaRes === '2K' || cinemaRes === '4K'
                                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black shadow-[0_0_14px_rgba(251,191,36,0.5)]'
                                        : 'bg-[#0e1017]/90 text-slate-400 hover:text-white border border-white/10'
                                }`}
                                title="Oyun dokularını, yazıları ve detayları jilet gibi keskinleştirir (Super-Resolution Clarity)"
                            >
                                <span>✨ Süper Netlik</span>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                                    clarityBoost || cinemaRes === '2K' || cinemaRes === '4K'
                                        ? 'bg-black/25 text-black'
                                        : 'bg-white/10 text-slate-400'
                                }`}>
                                    {clarityBoost || cinemaRes === '2K' || cinemaRes === '4K' ? 'AÇIK' : 'KAPALI'}
                                </span>
                            </button>

                            {/* Çözünürlük Seçici (1080p / 2K / 4K) */}
                            <div className="flex items-center bg-[#0e1017]/90 border border-white/10 rounded-full p-0.5 shadow-xl">
                                <button
                                    onClick={() => setCinemaRes('1080p')}
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                        cinemaRes === '1080p'
                                            ? 'bg-amber-400 text-black shadow-md'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    1080p FHD
                                </button>
                                <button
                                    onClick={() => setCinemaRes('2K')}
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                        cinemaRes === '2K'
                                            ? 'bg-amber-400 text-black shadow-md'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    2K QHD
                                </button>
                                <button
                                    onClick={() => setCinemaRes('4K')}
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                        cinemaRes === '4K'
                                            ? 'bg-amber-400 text-black shadow-md'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    4K UHD
                                </button>
                            </div>
                            <button
                                onClick={onToggleFullscreen}
                                className="flex items-center gap-1.5 bg-[#0e1017]/85 hover:bg-[#1a1d2b] border border-white/10 hover:border-white/30 text-slate-300 hover:text-white px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-2xl cursor-pointer transition"
                                title="Tam Ekrandan Çık (ESC veya F)"
                            >
                                <Minimize2 size={13} className="text-amber-400" />
                                <span>Küçült (ESC)</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* TAM EKRAN SİNEMA MODU: ALT GEZİNME & OYNATMA HUD */}
                {isFullscreen && (
                    <div className={`absolute bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-xl w-[90%] transition-opacity duration-300 pointer-events-auto ${showHud ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                        {/* Oynatma İlerleme Çubuğu (Scrubber) */}
                        <div className="w-full bg-[#0e1017]/90 backdrop-blur-md border border-white/10 px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-3">
                            <span className="font-mono text-xs font-bold text-white tabular-nums w-12 text-right">
                                {fmtTime(curT)}
                            </span>
                            <input
                                type="range"
                                min="0"
                                max={player.duration || 1}
                                step="0.01"
                                value={curT}
                                onChange={(e) => player.seek(Number(e.target.value))}
                                className="flex-1 h-1.5 accent-amber-400 cursor-pointer rounded-lg bg-slate-700/80"
                            />
                            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums w-12">
                                {fmtTime(player.duration)}
                            </span>
                        </div>

                        {/* Kontrol Butonları */}
                        <div className="bg-[#0e1017]/90 backdrop-blur-md border border-white/10 px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-white">
                            <button onClick={() => player.seek(0)} title="Başa Git (Home)" className="p-1.5 hover:text-amber-400 transition cursor-pointer">
                                <SkipBack size={15} />
                            </button>
                            <button onClick={() => player.seek(curT - 1 / 30)} title="1 Kare Geri (←)" className="p-1.5 hover:text-amber-400 transition cursor-pointer">
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                onClick={() => player.toggle()}
                                title="Oynat / Durdur (Space)"
                                className="w-8 h-8 rounded-full bg-amber-400 hover:bg-amber-300 text-black flex items-center justify-center font-bold shadow-lg transition cursor-pointer"
                            >
                                {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                            </button>
                            <button onClick={() => player.seek(curT + 1 / 30)} title="1 Kare İleri (→)" className="p-1.5 hover:text-amber-400 transition cursor-pointer">
                                <ChevronRight size={16} />
                            </button>
                            <button onClick={() => player.seek(player.duration)} title="Sona Git (End)" className="p-1.5 hover:text-amber-400 transition cursor-pointer">
                                <SkipForward size={15} />
                            </button>
                            <div className="h-4 w-px bg-white/20 mx-1" />
                            <button onClick={onToggleFullscreen} title="Tam Ekrandan Çık (F veya ESC)" className="p-1.5 hover:text-amber-400 transition cursor-pointer text-slate-300">
                                <Minimize2 size={15} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

/* ====================================================================== KAYNAK MONİTÖRÜ */
export function SourceMonitor({ player, project, mediaMap, setSelected, selected, apply, endGroup }) {
    const settings = project.settings;
    const progSize = useProgramSize(project, mediaMap);
    const t = player.playhead.get();
    const activeV = activeVideoItemsAt(project, t);
    const baseClip = activeV[0] || null;
    const bm = baseClip ? mediaMap.get(baseClip.mediaId) : null;
    const curSW = (bm && bm.width) ? bm.width : progSize.w;
    const curSH = (bm && bm.height) ? bm.height : progSize.h;
    const srcA = curSW / Math.max(1, curSH);
    const [boxRef, size] = useFit(srcA);
    const canvasRef = useRef(null);
    useEffect(() => { player.attachSrc(canvasRef.current); return () => player.attachSrc(null); }, [player]);
    useEffect(() => { player.invalidate(); }, [size.w, curSW, curSH, player]);

    useActiveKey(player, project);
    const zooms = orderedOverlays(project).filter((it) => it.type === 'zoom' && isActiveAt(it, t));

    const vertical = settings.outputFormat === 'vertical';
    // Yalnızca kullanıcı "kamera-oyun" modunu seçtiğinde kamera çerçevesi aktif olur!
    const camMode = vertical && settings.layoutMode === 'kamera-oyun';
    const camH = evenInt(1920 * (settings.camRatio || 0.34));
    const cam = camGeometry(settings.camBox || { x: 0.04, y: 0.06, w: 0.26 }, srcA, 1080 / camH);
    const gameH = camMode ? 1920 - camH : Math.round(1920 * 0.65);
    const gameRect = coverRect(srcA, 1080, camMode ? gameH : 1920, settings.gameFocus ?? 0.5, 0.5);

    const dragSettings = (e, fn) => {
        const grp = newGesture();
        startDrag(e, (dx, dy) => apply((p) => patchSettings(p, fn(dx, dy)), grp, 1e9), () => endGroup());
    };
    const dragZoom = (e, it, fn) => {
        setSelected([it.id]);
        const grp = newGesture(); const s = it.srcBox;
        startDrag(e, (dx, dy) => apply((p) => patchItem(p, it.id, { srcBox: fn(s, dx, dy) }), grp, 1e9), () => endGroup());
    };

    return (
        <div ref={boxRef} className="flex-1 min-h-0 min-w-0 flex items-center justify-center p-2">
            <div className="relative bg-[#0d0d12] rounded-2xl overflow-hidden border border-[#383838] shadow-[0_20px_60px_rgba(0,0,0,0.9)]" style={{ width: size.w, height: size.h }}>
                <canvas ref={canvasRef} className="block w-full h-full" />

                {size.w > 0 && vertical && camMode && (
                    <div
                        onPointerDown={(e) => { const s = settings.camBox || { x: 0.04, y: 0.06, w: 0.26 }; dragSettings(e, (dx, dy) => ({ camBox: { ...s, x: clamp(s.x + dx / size.w, 0, 1 - cam.w), y: clamp(s.y + dy / size.h, 0, 1 - cam.h) } })); }}
                        style={{ left: cam.x * size.w, top: cam.y * size.h, width: cam.w * size.w, height: cam.h * size.h }}
                        className="absolute border-2 border-amber-400 bg-amber-400/10 rounded-md cursor-move z-10"
                    >
                        <span className="absolute top-1 left-1 bg-amber-400 text-black text-[9px] px-1.5 py-0.5 rounded font-black uppercase">Yüz Kamerası</span>
                        <Handle color="bg-amber-400" onPointerDown={(e) => { const s = settings.camBox || { x: 0.04, y: 0.06, w: 0.26 }; dragSettings(e, (dx) => ({ camBox: { ...s, w: clamp(s.w + dx / size.w, 0.06, 1) } })); }} />
                    </div>
                )}

                {size.w > 0 && zooms.map((it) => {
                    const b = it.srcBox;
                    return (
                        <div key={it.id}
                            onPointerDown={(e) => dragZoom(e, it, (s, dx, dy) => ({ ...s, x: clamp(s.x + dx / size.w, 0, 1 - s.w), y: clamp(s.y + dy / size.h, 0, 1 - s.h) }))}
                            style={{ left: b.x * size.w, top: b.y * size.h, width: b.w * size.w, height: b.h * size.h }}
                            className={`absolute border-2 border-dashed border-[#D4B87A] bg-[#D4B87A]/15 rounded cursor-move ${selected.includes(it.id) ? 'ring-2 ring-white' : ''} z-10`}
                        >
                            <span className="absolute top-0.5 left-0.5 bg-[#D4B87A] text-black text-[9px] font-black px-1.5 py-0.5 rounded"> Zoom</span>
                            <Handle onPointerDown={(e) => dragZoom(e, it, (s, dx, dy) => ({ ...s, w: clamp(s.w + dx / size.w, 0.04, 1 - s.x), h: clamp(s.h + dy / size.h, 0.04, 1 - s.y) }))} />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
