import React, { useReducer, useRef, useState, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import {
    Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, Upload, Type, ZoomIn, Music, Image as ImageIcon, Download, Cpu,
    RotateCcw, RotateCw, FolderOpen, Save, Film, Sliders, ShieldAlert, ShieldCheck, Smartphone, Captions, Columns, Square, Monitor, Settings, Keyboard, Maximize2,
} from 'lucide-react';

import { Player } from './engine/player.js';
import { invoke, on, available, pathOfFile, kindFromPath } from './lib/ipc.js';
import { uid, toFileUrl, baseName, fmtTime, clamp, startDrag } from './lib/util.js';
import {
    createProject, createHistory, historyReducer, createVideoItem, createAudioItem, createImageItem, createTextItem, createZoomItem,
    buildProgram, itemEnd, trackOf, canDropOn, findFreeTrack, ITEM_TRACK_TYPE, splitItemAt, deleteItems, duplicateItem, serializeProject, parseProject, MIN_DUR, patchSettings, normalizeFormat, isVerticalFormat, activeVideoItemsAt,
} from './lib/project.js';
import { buildRenderSpec } from './lib/exporter.js';
import { buildBuiltinPayloads } from './lib/synth.js';
import { initSavedFonts } from './lib/fonts.js';

import LeftPanel from './components/LeftPanel.jsx';
import Timeline from './components/Timeline.jsx';
import Inspector from './components/Inspector.jsx';
import ExportModal from './components/ExportModal.jsx';
import ActivationModal from './components/ActivationModal.jsx';
import UpdateModal from './components/UpdateModal.jsx';
import pkg from '../package.json';

const CURRENT_VERSION = pkg.version;
import AdminDevicesModal from './components/AdminDevicesModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import logoPng from '../public/logo.png';
import { loadShortcuts, saveShortcuts, matchesShortcut, DEFAULT_SHORTCUTS } from './lib/shortcuts.js';
import TranscribeModal from './components/TranscribeModal.jsx';
import SilenceCutModal from './components/SilenceCutModal.jsx';
import { OutputMonitor, SourceMonitor } from './components/Monitors.jsx';
import { Btn, Toasts } from './components/ui.jsx';

const player = new Player();
if (typeof window !== 'undefined') window.__player = player; // hata ayıklama

function TimeReadout() {
    const t = useSyncExternalStore(player.playhead.subscribe, player.playhead.get);
    return <span className="text-[11px] font-mono text-[#d8b4fe] bg-[#12101e] px-2.5 py-1 rounded-md border border-[#2e234a] tabular-nums select-none">{fmtTime(t)} / {fmtTime(player.duration)}</span>;
}
function PlayButton() {
    const playing = useSyncExternalStore(player.playing.subscribe, player.playing.get);
    return (
        <button onClick={() => player.toggle()} title="Oynat / Durdur (Space)" className="w-9 h-9 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-95 flex items-center justify-center text-white font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.35)] transition cursor-pointer select-none">
            {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
        </button>
    );
}

export default function App() {
    const [hist, dispatch] = useReducer(historyReducer, null, () => createHistory(createProject()));
    const project = hist.present;
    const [media, setMedia] = useState([]);
    const [selected, setSelected] = useState([]);
    const [pxPerSec, setPxPerSec] = useState(60);
    const [snap, setSnap] = useState(true);
    const [safeZone, setSafeZone] = useState(false);
    const [monitorMode, setMonitorMode] = useState('single');
    const [tlH, setTlH] = useState(310);
    const [toasts, setToasts] = useState([]);
    const [projectPath, setProjectPath] = useState(null);
    const [restoreJson, setRestoreJson] = useState(null);
    const [libItems, setLibItems] = useState([]);
    const [libManage, setLibManage] = useState(false);

    const [license, setLicense] = useState({ loading: true, activated: false, hwid: '' });
    const [showExport, setShowExport] = useState(false);
    const [showAdminModal, setShowAdminModal] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [shortcuts, setShortcuts] = useState(() => loadShortcuts());
    const shortcutsRef = useRef(shortcuts); shortcutsRef.current = shortcuts;
    const [updateInfo, setUpdateInfo] = useState(null);
    const [updateModal, setUpdateModal] = useState(null);
    const [showTranscribe, setShowTranscribe] = useState(false);
    const [showSilenceModal, setShowSilenceModal] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [exp, setExp] = useState({ resolution: '2K', fps: 60, quality: 'high', encoder: 'libx264' });
    const [encoders, setEncoders] = useState([]);
    const [rendering, setRendering] = useState(false);
    const [progress, setProgress] = useState({ pct: 0, eta: null, speed: 0 });
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const projectRef = useRef(project); projectRef.current = project;
    const selectedRef = useRef(selected); selectedRef.current = selected;
    const mediaRef = useRef(media); mediaRef.current = media;
    const pathRef = useRef(projectPath); pathRef.current = projectPath;

    // Donanım lisans denetimi (HWID)
    useEffect(() => {
        if (available) {
            invoke('get-license-status')
                .then((res) => {
                    if (res) {
                        setLicense({ loading: false, activated: !!res.activated, hwid: res.hwid || '', isAdmin: !!res.isAdmin });
                    } else {
                        setLicense({ loading: false, activated: false, hwid: '' });
                    }
                })
                .catch((err) => {
                    console.warn('[License] Hata:', err);
                    setLicense({ loading: false, activated: false, hwid: '' });
                });
        } else {
            // Web/tarayıcı önizleme modunda engelleme
            setLicense({ loading: false, activated: true, hwid: 'DEV-BROWSER-MODE' });
        }
        initSavedFonts();
        // Otomatik Güncelleme Denetimi
        if (available) {
            invoke('check-update')
                .then((up) => {
                    if (up && up.version) {
                        setUpdateInfo(up);
                        const isNewer = up.version !== CURRENT_VERSION;
                        if (isNewer) {
                            setUpdateModal({ mode: 'available', data: up });
                        } else {
                            const welcomed = localStorage.getItem('wispflow_welcomed_version');
                            if (welcomed !== CURRENT_VERSION && up.notes && up.notes.length) {
                                setUpdateModal({ mode: 'whats-new', data: up });
                            }
                        }
                    }
                })
                .catch(() => {});
        }
        document.fonts.ready.then(() => {
            player.invalidate(); // Dış fontlar yüklendiğinde canvas'ı tetikleyip yeniden çizdir
        });
    }, []);
    const expRef = useRef(exp); expRef.current = exp;

    const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
    const usage = useMemo(() => { const m = new Map(); project.items.forEach((i) => i.mediaId && m.set(i.mediaId, (m.get(i.mediaId) || 0) + 1)); return m; }, [project.items]);
    const duration = useMemo(() => buildProgram(project).end, [project]);
    const stats = useMemo(() => {
        const c = (t) => project.items.filter((i) => i.type === t).length;
        return { clips: c('video'), texts: c('text'), images: c('image'), zooms: c('zoom'), audios: c('audio') };
    }, [project.items]);

    const handleOpenUpdateLink = useCallback((url) => {
        if (!url) return;
        if (available) invoke('open-external-url', url);
        else window.open(url, '_blank');
    }, []);

    const handleCloseUpdateModal = useCallback(() => {
        if (updateModal?.mode === 'whats-new') {
            localStorage.setItem('wispflow_welcomed_version', CURRENT_VERSION);
        }
        setUpdateModal(null);
    }, [updateModal]);

    const apply = useCallback((fn, group, window) => dispatch({ type: 'apply', fn, group, window, t: performance.now() }), []);
    const endGroup = useCallback(() => dispatch({ type: 'endGroup' }), []);

    const toast = useCallback((msg, type = 'info', ms = 4800) => {
        const id = uid('t');
        setToasts((t) => [...t, { id, msg, type }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
    }, []);

    const setMediaList = useCallback((fn) => { mediaRef.current = fn(mediaRef.current); setMedia(mediaRef.current); }, []);
    const patchMedia = useCallback((id, patch) => setMediaList((l) => l.map((m) => (m.id === id ? { ...m, ...patch } : m))), [setMediaList]);

    /* ---------------------------------------------------------------- önizleme motoru */
    useEffect(() => { player.setData(project, media); }, [project, media]);
    useEffect(() => {
        const ids = new Set(project.items.map((i) => i.id));
        setSelected((s) => { const f = s.filter((x) => ids.has(x)); return f.length === s.length ? s : f; });
    }, [project.items]);

    useEffect(() => on('render-progress', (p) => setProgress(p)), []);

    /* ---------------------------------------------------------------- medya içe aktarma */
    const loadMediaExtras = useCallback((m) => {
        if (m.kind !== 'image' && (m.hasAudio || m.kind === 'audio')) {
            invoke('extract-waveform', m.path, m.duration).then((w) => w && patchMedia(m.id, { peaks: w.peaks, barsPerSec: w.barsPerSec }));
        }
        if (m.kind === 'video') invoke('media-thumb', m.path, Math.min(1, m.duration * 0.1)).then((th) => th && patchMedia(m.id, { thumb: th }));
    }, [patchMedia]);

    /** Öğeyi uygun katmana koyar: önce istenen katman, sonra çakışmasız ilk katman, yoksa otomatik yeni katman */
    const placeItem = useCallback((make, { type, start, dur, prefer, trackId }) => {
        const p = projectRef.current;
        const tType = ITEM_TRACK_TYPE[type];
        let tr = null, newTrack = null;
        const want = trackId && trackOf(p, trackId);
        if (want && canDropOn(type, want)) tr = want;
        if (!tr) tr = findFreeTrack(p, tType, start, dur, prefer);
        if (!tr) {
            if (p.tracks.some((t) => t.type === tType && t.locked) && !p.tracks.some((t) => t.type === tType && !t.locked) && tType === 'video') {
                toast('Kilitli olmayan bir video katmanı yok.', 'error'); return null;
            }
            const n = p.tracks.filter((t) => t.type === tType).length + 1;
            newTrack = { id: uid('track'), type: tType, visible: true, locked: false, name: tType === 'audio' ? `A${n} Ses` : tType === 'video' ? `V${n} Video` : `FX${n} Katman` };
            tr = newTrack;
        }
        const item = make(tr.id);
        apply((pp) => ({
            ...pp,
            tracks: newTrack ? (tType === 'audio' ? [...pp.tracks, newTrack] : [newTrack, ...pp.tracks]) : pp.tracks,
            items: [...pp.items, item],
        }));
        setSelected([item.id]);
        return item;
    }, [apply, toast]);

    const addMediaToTimeline = useCallback((m, opts = {}) => {
        const p = projectRef.current;
        const ph = player.playhead.get();
        if (m.kind === 'video') {
            const want = opts.trackId && trackOf(p, opts.trackId);
            const tr = (want && canDropOn('video', want)) ? want : (p.tracks.find((x) => x.id === 'track-v1' && !x.locked) || p.tracks.find((x) => x.type === 'video' && !x.locked));
            if (!tr) return toast('Kilitli olmayan bir video katmanı yok.', 'error');
            const end = p.items.filter((i) => i.trackId === tr.id).reduce((a, i) => Math.max(a, itemEnd(i)), 0);
            return placeItem((id) => createVideoItem(m, id, opts.t ?? end), { type: 'video', start: opts.t ?? end, dur: m.duration, trackId: tr.id });
        }
        if (m.kind === 'audio') return placeItem((id) => createAudioItem(m, id, opts.t ?? ph), { type: 'audio', start: opts.t ?? ph, dur: m.duration, prefer: 'track-a1', trackId: opts.trackId });
        return placeItem((id) => createImageItem(m, id, opts.t ?? ph), { type: 'image', start: opts.t ?? ph, dur: 5, prefer: 'track-v2', trackId: opts.trackId });
    }, [placeItem, toast]);

    const importPaths = useCallback(async (paths) => {
        const added = [];
        for (const path of paths) {
            const kind0 = kindFromPath(path);
            if (!kind0) { toast(`Desteklenmeyen dosya: ${baseName(path)}`, 'error'); continue; }
            const existing = mediaRef.current.find((m) => m.path === path);
            if (existing) { added.push(existing); continue; }
            const info = await invoke('probe-media', path);
            if (!info || !info.ok) { toast(`Dosya okunamadı: ${baseName(path)}`, 'error'); continue; }
            let kind = kind0;
            if (kind === 'video' && !info.hasVideo) kind = 'audio';
            const m = {
                id: uid('media'), path, name: baseName(path), kind, duration: kind === 'image' ? 0 : info.duration, width: info.width, height: info.height,
                fps: info.fps, hasAudio: info.hasAudio, url: toFileUrl(path), peaks: null, barsPerSec: 1, thumb: null, missing: false,
            };
            setMediaList((l) => [...l, m]);
            added.push(m);
            loadMediaExtras(m);
        }
        // zaman çizelgesi boşsa ilk videoyu otomatik yerleştir
        const firstVideo = added.find((m) => m.kind === 'video');
        if (firstVideo && !projectRef.current.items.some((i) => i.type === 'video')) {
            addMediaToTimeline(firstVideo, { t: 0 });
            player.seek(0);
            setPxPerSec(clamp((window.innerWidth - 176 - 420) / Math.max(5, firstVideo.duration), 6, 200));
        }
        return added;
    }, [addMediaToTimeline, loadMediaExtras, setMediaList, toast]);

    const pickAndImport = useCallback(async (type, addToTimeline) => {
        if (!available) return toast('Dosya seçimi yalnızca masaüstü uygulamasında çalışır.', 'error');
        const paths = await invoke('select-media-files', type, true);
        if (!paths || !paths.length) return;
        const added = await importPaths(paths);
        if (addToTimeline) added.forEach((m) => { if (m.kind === type) addMediaToTimeline(m); });
    }, [addMediaToTimeline, importPaths, toast]);

    const removeMedia = useCallback((id) => {
        if (projectRef.current.items.some((i) => i.mediaId === id)) return toast('Bu medya zaman çizelgesinde kullanılıyor; önce klipleri sil.', 'error');
        setMediaList((l) => l.filter((m) => m.id !== id));
    }, [setMediaList, toast]);

    /* ---------------------------------------------------------------- düzenleme işlemleri */
    const addText = useCallback(() => {
        const t = player.playhead.get();
        placeItem((id) => createTextItem(id, t), { type: 'text', start: t, dur: 4, prefer: 'track-v2' });
    }, [placeItem]);



    /* ---------------------------------------------------------------- otomatik altyazi */
    const openTranscribe = useCallback(() => {
        if (!project.items.some((i) => i.type === 'video')) return toast('Önce zaman çizelgesine bir video ekle.', 'error');
        setShowTranscribe(true);
    }, [project.items, toast]);

    const onTranscribeResult = useCallback((segments, videoItem) => {
        const p = projectRef.current;
        let cur = p;

        // Video klibinin timeline offsetini ve kaynak kırpma aralığını hesapla
        // videoItem: { timelineStart, duration, sourceStart, speed } gibi alanlara sahip
        const vi = videoItem || p.items.find((i) => i.type === 'video');
        const clipTimelineStart = vi ? (vi.timelineStart || 0) : 0;
        const clipDuration = vi ? (vi.duration || Infinity) : Infinity;
        const clipSourceStart = vi ? (vi.sourceStart || 0) : 0;
        const clipSpeed = vi ? (vi.speed || 1) : 1;
        const clipEnd = clipTimelineStart + clipDuration;

        // Segment'i video klibinin zaman dilimiyle filtrele ve offset uygula
        const filteredSegs = segments.filter((seg) => {
            // Whisper, ham kaynak dosyadan transkripsiyon yapıyor.
            // sourceStart: video klibin kaynaktaki başlangıç anı (sn)
            // Segment zamanları kaynak dosyaya göre → klibe göre filtreleme yap
            const segSourceEnd = seg.end;
            const segSourceStart = seg.start;
            // Klip aralığı dışındaki segmentleri at
            return segSourceEnd > clipSourceStart && segSourceStart < (clipSourceStart + clipDuration * clipSpeed);
        }).map((seg) => {
            // Kaynak zamanı → timeline zamanına çevir
            const tStart = clipTimelineStart + (seg.start - clipSourceStart) / clipSpeed;
            const tEnd = clipTimelineStart + (seg.end - clipSourceStart) / clipSpeed;
            // Klip sınırlarına kırp
            const clampedStart = Math.max(clipTimelineStart, tStart);
            const clampedEnd = Math.min(clipEnd, tEnd);
            return { ...seg, tStart: clampedStart, tEnd: Math.max(clampedStart + 0.1, clampedEnd) };
        });

        const segsToAdd = filteredSegs.length > 0 ? filteredSegs : segments.map((seg) => ({
            ...seg,
            tStart: Math.max(0, seg.start),
            tEnd: Math.max(seg.start + 0.3, seg.end),
        }));

        for (const seg of segsToAdd) {
            const tStart = seg.tStart;
            const dur = seg.tEnd - seg.tStart;
            const item = {
                id: uid('sub'),
                type: 'text',
                name: 'Altyazı',
                trackId: '',
                text: seg.text,
                timelineStart: tStart,
                duration: dur,
                anim: 'fade',
                animDur: 0.15,
                x: 0.5,
                y: 0.84,
                fontSize: 58,
                fontFamily: "'Arial Black', sans-serif",
                bold: true,
                italic: false,
                color: '#ffffff',
                strokeWidth: 5,
                strokeColor: '#000000',
                shadowBlur: 14,
                shadowColor: '#000000',
                letterSpacing: 0,
                opacity: 100,
                fadeIn: 0.08,
                fadeOut: 0.08,
                hasBg: true,
                bgColor: '#000000',
                bgOpacity: 0.55,
                bgPadding: 14,
                bgRadius: 10,
                rotation: 0,
                speed: 1,
            };
            const freeTr = findFreeTrack(cur, 'video', tStart, dur, 'track-v2');
            let tr = freeTr;
            let newTrack = null;
            if (!tr) {
                const n = cur.tracks.filter((t) => t.type === 'video').length + 1;
                newTrack = { id: uid('track'), type: 'video', visible: true, locked: false, name: 'V' + n + ' Altyazı' };
                tr = newTrack;
            }
            item.trackId = tr.id;
            cur = {
                ...cur,
                tracks: newTrack ? [newTrack, ...cur.tracks] : cur.tracks,
                items: [...cur.items, item],
            };
        }
        apply(() => cur);
        toast(segments.length + ' altyazı eklendi.', 'ok');
    }, [apply, toast]);

    const addZoom = useCallback(() => {
        const t = player.playhead.get();
        placeItem((id) => createZoomItem(id, t), { type: 'zoom', start: t, dur: 4, prefer: 'track-fx' });
    }, [placeItem]);

    const mergeItems = useCallback((ids) => {
        const p = projectRef.current;
        const toMerge = p.items.filter((i) => ids.includes(i.id)).sort((a, b) => a.timelineStart - b.timelineStart);
        if (toMerge.length < 2) return;
        const first = toMerge[0];
        const start = first.timelineStart;
        const end = toMerge.reduce((mx, i) => Math.max(mx, itemEnd(i)), itemEnd(first));
        const hasDiffSettings = toMerge.some((it) =>
            it.videoScale !== first.videoScale ||
            it.videoX !== first.videoX ||
            it.videoY !== first.videoY ||
            it.videoRot !== first.videoRot ||
            it.look !== first.look ||
            it.speed !== first.speed ||
            it.chromaKey !== first.chromaKey
        );
        const isContiguous = (() => {
            for (let i = 1; i < toMerge.length; i++) {
                const prev = toMerge[i - 1];
                const cur = toMerge[i];
                const isSameMedia = prev.mediaId === cur.mediaId;
                const isTouchingTimeline = Math.abs(itemEnd(prev) - cur.timelineStart) < 0.1;
                const prevSourceEnd = (prev.sourceStart || 0) + prev.duration * (prev.speed || 1);
                const isContiguousSource = Math.abs(prevSourceEnd - (cur.sourceStart || 0)) < 0.15;
                const isSameSpeed = Math.abs((prev.speed || 1) - (cur.speed || 1)) < 0.01;
                if (!(isSameMedia && isTouchingTimeline && isContiguousSource && isSameSpeed)) return false;
            }
            return true;
        })();
        if (!isContiguous) {
            toast('Farklı sahneler veya arası kesilip atılmış klipler tek blokta birleştirilemez (birleştirilirse aradaki kesilen yerler geri gelir ve 2. vuruş kaybolur!). Zaman çizgisinde yan yana kesik bıraktığında oynatıcı artık sıfır takılmayla kesintisiz oynatır.', 'info', 7500);
            return;
        }
        const merged = { ...first, id: uid(first.type), timelineStart: start, duration: end - start, name: first.name.replace(/\s*\(birleşik\)/g, '') };
        const mSet = new Set(ids);
        apply((proj) => ({ ...proj, items: [...proj.items.filter((i) => !mSet.has(i.id)), merged] }));
        setSelected([merged.id]);
        toast('Bölünmüş parçalar başarıyla tek klip olarak birleştirildi.', 'ok');
    }, [apply, toast]);

    const splitAtPlayhead = useCallback(() => {
        const p = projectRef.current, sel = selectedRef.current;
        let t = player.playhead.get();

        // Eğer duraklatılmışken video izleniyorsa, kullanıcının ekranda gördüğü GERÇEK kare anına kenetlen
        if (!player.playing.get()) {
            try {
                const activeV = activeVideoItemsAt(p, t);
                if (activeV && activeV.length) {
                    const base = activeV[0];
                    const key = player.getClipKey(base);
                    const v = player.videos.get(key);
                    if (v && Number.isFinite(v.currentTime) && v.currentTime > 0) {
                        const exactVideoTime = base.timelineStart + (v.currentTime - (base.sourceStart || 0)) / (base.speed || 1);
                        if (Math.abs(exactVideoTime - t) < 0.25) {
                            t = exactVideoTime;
                        }
                    }
                }
            } catch (_) {}
        }

        const MIN_CUT = 0.005; // 5ms hassasiyet (60fps için 1 kare altı)

        // 1. Öncelik: Eğer kullanıcının seçtiği klip(ler) varsa ve playhead bunların üzerindeyse sadece onları böl
        let targets = p.items.filter((i) => sel.includes(i.id) && t > i.timelineStart + MIN_CUT && t < itemEnd(i) - MIN_CUT && !trackOf(p, i.trackId)?.locked);

        // 2. Akıllı Yedekleme: Eğer seçili klip playhead altında değilse (kullanıcı başka klip seçili unutmuşsa veya seçim yoksa),
        // doğrudan playhead'in altındaki tüm kilitlenmemiş katmandaki klipleri hedef al
        if (!targets.length) {
            targets = p.items.filter((i) => t > i.timelineStart + MIN_CUT && t < itemEnd(i) - MIN_CUT && !trackOf(p, i.trackId)?.locked);
        }

        if (!targets.length) return toast('Bölmek için playhead\'i bir klibin üzerine getir.');
        let cur = p; const newSel = [];
        for (const it of targets) { const r = splitItemAt(cur, it.id, t); if (r) { cur = r.project; newSel.push(r.secondId); } }
        apply(() => cur); setSelected(newSel);
    }, [apply, toast]);

    const rippleTrimAtPlayhead = useCallback((side = 'left') => {
        const p = projectRef.current;
        let t = player.playhead.get();
        if (!player.playing.get()) {
            const vid = player.renderer?.primaryVideo;
            if (vid && vid.readyState >= 2 && !vid.seeking) {
                const clip = activeVideoItemsAt(p, t)[0];
                if (clip) t = clamp(clip.timelineStart + (vid.currentTime - (clip.sourceStart || 0)) / (clip.speed || 1), 0, player.duration);
            }
        }

        const sel = selectedRef.current;
        let target = null;
        if (sel.length === 1) {
            const it = p.items.find((i) => i.id === sel[0]);
            if (it && t >= it.timelineStart + 0.02 && t <= itemEnd(it) - 0.02) target = it;
        }
        if (!target) {
            target = p.items.find((i) => t > i.timelineStart + 0.02 && t < itemEnd(i) - 0.02 && !trackOf(p, i.trackId)?.locked);
        }
        if (!target) return;

        const splitRes = splitItemAt(p, target.id, t);
        if (!splitRes) return;

        const toDeleteId = side === 'left' ? target.id : splitRes.secondId;
        const remainingId = side === 'left' ? splitRes.secondId : target.id;

        const afterDel = deleteItems(splitRes.project, [toDeleteId], true);
        apply(() => afterDel);
        setSelected([remainingId]);
        if (side === 'left') {
            player.seek(target.timelineStart);
        }
        toast(`Ripple Trim (${side === 'left' ? 'Q - Solu Kes' : 'W - Sağı Kes'}) uygulandı!`, 'ok');
    }, [apply, toast]);

    const deleteSelected = useCallback((ripple) => {
        const p = projectRef.current;
        const ids = selectedRef.current.filter((id) => { const it = p.items.find((i) => i.id === id); return it && !trackOf(p, it.trackId)?.locked; });
        if (!ids.length) return;
        apply((pp) => deleteItems(pp, ids, ripple)); setSelected([]);
    }, [apply]);

    const duplicateSelected = useCallback(() => {
        const ids = selectedRef.current;
        if (!ids.length) return;
        let cur = projectRef.current; const out = [];
        for (const id of ids) { const r = duplicateItem(cur, id); if (r) { cur = r.project; out.push(r.id); } }
        apply(() => cur); setSelected(out);
    }, [apply]);

    const detachAudioSelected = useCallback(() => {
        const ids = selectedRef.current;
        if (!ids.length) return toast('Sesi ayırmak için önce bir video klibi seçin.', 'error');
        const p = projectRef.current;
        const vItem = p.items.find((i) => ids.includes(i.id) && i.type === 'video');
        if (!vItem) return toast('Sesi ayırmak için bir video klibi seçin.', 'error');
        const m = mediaRef.current.find((media) => media.id === vItem.mediaId);
        if (!m || !m.hasAudio) return toast('Bu videoda ses kanalı bulunmuyor.', 'error');
        if ((vItem.volume ?? 1) <= 0) return toast('Bu videonun sesi zaten ayrılmış veya kapatılmış.', 'error');

        const vEnd = itemEnd(vItem);
        let audioTrack = p.tracks.find((t) => t.type === 'audio' && !t.locked && !p.items.some(
            (it) => it.trackId === t.id && it.timelineStart < vEnd - 1e-6 && itemEnd(it) > vItem.timelineStart + 1e-6
        ));

        let updatedTracks = [...p.tracks];
        if (!audioTrack) {
            const nextIdx = p.tracks.filter((t) => t.type === 'audio').length + 1;
            const newTrackId = `track-a${nextIdx}`;
            audioTrack = { id: newTrackId, name: `A${nextIdx} Müzik / Ses`, type: 'audio', visible: true, locked: false };
            updatedTracks.push(audioTrack);
        }

        const newAudioItem = {
            id: uid('aud'),
            type: 'audio',
            trackId: audioTrack.id,
            mediaId: vItem.mediaId,
            name: `${vItem.name} (Ses)`,
            timelineStart: vItem.timelineStart,
            duration: vItem.duration,
            sourceStart: vItem.sourceStart || 0,
            speed: vItem.speed || 1,
            volume: vItem.volume ?? 1,
            fadeIn: vItem.fadeIn || 0,
            fadeOut: vItem.fadeOut || 0,
        };

        apply((prev) => ({
            ...prev,
            tracks: updatedTracks,
            items: prev.items.map((it) => (it.id === vItem.id ? { ...it, volume: 0 } : it)).concat(newAudioItem),
        }), 'detachAudio', 900);

        setSelected([newAudioItem.id]);
        toast('Ses videodan ayrıldı ve ses katmanına eklendi.', 'ok');
    }, [apply, setSelected, toast]);

    const addTrack = useCallback((type) => {
        const p = projectRef.current;
        const n = p.tracks.filter((t) => t.type === type).length + 1;
        const tr = { id: uid('track'), type, visible: true, locked: false, name: type === 'video' ? `V${n + 0} Video` : type === 'audio' ? `A${n} Ses` : `FX${n} Katman` };
        apply((pp) => {
            const tracks = [...pp.tracks];
            let idx = 0;
            if (type === 'video') idx = Math.max(0, tracks.findIndex((t) => t.type === 'video'));
            else if (type === 'audio') idx = tracks.length;
            tracks.splice(idx, 0, tr);
            return { ...pp, tracks };
        });
    }, [apply]);

    const patchTrack = useCallback((id, patch) => apply((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })), [apply]);
    const reorderTracks = useCallback((sourceIdx, targetIdx) => {
        if (sourceIdx === targetIdx) return;
        apply((p) => {
            const next = [...p.tracks];
            const [moved] = next.splice(sourceIdx, 1);
            next.splice(targetIdx, 0, moved);
            return { ...p, tracks: next };
        }, 'reorder-tracks', 300);
    }, [apply]);

    const deleteTrack = useCallback((id) => {
        const p = projectRef.current;
        const tr = trackOf(p, id);
        if (p.items.some((i) => i.trackId === id)) return toast('Katmanda öğe var; önce öğeleri sil veya taşı.', 'error');
        if (tr.type === 'video' && p.tracks.filter((t) => t.type === 'video').length <= 1) return toast('En az bir video katmanı kalmalı.', 'error');
        apply((pp) => ({ ...pp, tracks: pp.tracks.filter((t) => t.id !== id) }));
    }, [apply, toast]);

    const dropMedia = useCallback((mediaId, trackId, t) => {
        const m = mediaRef.current.find((x) => x.id === mediaId);
        if (m) addMediaToTimeline(m, { t, trackId });
    }, [addMediaToTimeline]);

    /* ---------------------------------------------------------------- proje kaydet / aç / otomatik kayıt */
    const saveProject = useCallback(async (saveAs = false) => {
        if (!available) return toast('Kaydetme yalnızca masaüstü uygulamasında çalışır.', 'error');
        const json = serializeProject(projectRef.current, mediaRef.current);
        const r = await invoke('save-project', json, saveAs ? null : pathRef.current);
        if (r) { setProjectPath(r.path); toast(`Proje kaydedildi: ${baseName(r.path)}`, 'ok', 2500); }
    }, [toast]);

    const loadProjectJson = useCallback(async (json, path) => {
        try {
            const { project: pr, media: ml } = parseProject(json);
            const exist = (await invoke('path-exists', ml.map((m) => m.path))) || ml.map(() => true);
            const list = await Promise.all(ml.map(async (m, i) => {
                const base = { id: m.id, path: m.path, name: m.name, kind: m.kind, duration: 0, width: 0, height: 0, fps: 0, hasAudio: false, url: toFileUrl(m.path), peaks: null, barsPerSec: 1, thumb: null, missing: !exist[i] };
                if (base.missing) return base;
                const info = await invoke('probe-media', m.path);
                if (!info || !info.ok) return { ...base, missing: true };
                return { ...base, duration: m.kind === 'image' ? 0 : info.duration, width: info.width, height: info.height, fps: info.fps, hasAudio: info.hasAudio };
            }));
            setMediaList(() => list);
            dispatch({ type: 'reset', project: pr });
            setSelected([]); setProjectPath(path || null); setRestoreJson(null);
            player.seek(0);
            list.filter((m) => !m.missing).forEach(loadMediaExtras);
            const miss = list.filter((m) => m.missing).length;
            toast(miss ? `Proje açıldı — ${miss} medya dosyası bulunamadı.` : 'Proje açıldı.', miss ? 'error' : 'ok');
        } catch (e) { toast('Proje açılamadı: ' + e.message, 'error'); }
    }, [loadMediaExtras, setMediaList, toast]);

    const openProject = useCallback(async () => {
        if (!available) return;
        const r = await invoke('open-project');
        if (r) loadProjectJson(r.json, r.path);
    }, [loadProjectJson]);

    useEffect(() => {
        if (!available) return;
        invoke('autosave-read').then((json) => {
            try { if (json && parseProject(json).project.items.length) setRestoreJson(json); } catch (_) { /* bozuk */ }
        });
    }, []);

    /* ---------------------------------------------------------------- kütüphane yükle + yerleşikleri ilk seferde yaz */
    useEffect(() => {
        if (!available) return;
        invoke('library-list').then(async (items) => {
            const list = items || [];
            const hasBuiltin = list.some((it) => it.builtin);
            if (!hasBuiltin) {
                try {
                    const payloads = await buildBuiltinPayloads();
                    for (const p of payloads) {
                        const saved = await invoke('library-write', { ...p, builtin: true });
                        if (saved) list.push(saved);
                    }
                } catch (_) { /* sticker/ses üretilemedi */ }
            }
            setLibItems(list.map((it) => ({
                ...it,
                url: it.path ? toFileUrl(it.path) : '',
            })));
        });
    }, []);

    useEffect(() => {
        if (!available || !project.items.length) return;
        const h = setTimeout(() => invoke('autosave-write', serializeProject(project, mediaRef.current)), 2000);
        return () => clearTimeout(h);
    }, [project, media]);
    /* ---------------------------------------------------------------- kutuphane yonetimi */
    const useLibItem = useCallback(async (it) => {
        if (it.kind === 'effect') {
            const sel = selectedRef.current;
            const p = projectRef.current;
            const target = sel.length ? p.items.find((i) => i.id === sel[0]) : null;
            if (it.look) {
                if (target?.type === 'video') apply((pp) => ({ ...pp, items: pp.items.map((i) => i.id === target.id ? { ...i, look: it.look } : i) }));
                else toast('Filtre uygulamak için önce bir video klibi seç.', 'error');
            } else if (it.anim) {
                if (target?.type === 'text') apply((pp) => ({ ...pp, items: pp.items.map((i) => i.id === target.id ? { ...i, anim: it.anim } : i) }));
                else {
                    const t = player.playhead.get();
                    placeItem((id) => ({ id, type: 'text', trackId: id, text: 'Metin Gir', timelineStart: t, duration: 4, anim: it.anim, animDur: 0.5, x: 0.1, y: 0.8, fontSize: 72, fontFamily: 'Impact, sans-serif', bold: true, color: '#ffffff', strokeWidth: 6, strokeColor: '#000000', shadowBlur: 0, shadowColor: '#000000', letterSpacing: 0, opacity: 100, fadeIn: 0, fadeOut: 0, hasBg: false, bgColor: '#000000', bgOpacity: 0.7, bgPadding: 12, bgRadius: 8, rotation: 0, speed: 1 }), { type: 'text', start: t, dur: 4, prefer: 'track-v2' });
                }
            } else if (it.id === 'fx-shake') {
                if (target?.type === 'video') apply((pp) => ({ ...pp, items: pp.items.map((i) => i.id === target.id ? { ...i, shake: 0.4 } : i) }));
                else toast('Sarsıntı efekti için önce bir video klibi seç.', 'error');
            } else if (it.id === 'fx-flash') {
                if (target?.type === 'video') apply((pp) => ({ ...pp, items: pp.items.map((i) => i.id === target.id ? { ...i, flash: 0.5 } : i) }));
                else toast('Flash efekti için önce bir video klibi seç.', 'error');
            }
            return;
        }
        if (it.kind === 'audio' && it.path) {
            const info = await invoke('probe-media', it.path);
            if (!info?.ok) return toast('Ses dosyası okunamıyor.', 'error');
            const actualPath = info.realPath || it.path;
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'audio',
                duration: info.duration, width: 0, height: 0, fps: 0, hasAudio: true,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false
            };
            if (!ex) setMediaList((l) => [...l, m]);
            addMediaToTimeline(m);
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2200);
        } else if (it.kind === 'video' && it.path) {
            const info = await invoke('probe-media', it.path);
            if (!info?.ok) return toast('Video dosyası okunamıyor.', 'error');
            const actualPath = info.realPath || it.path;
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const isGreen = /green|ye[sş]il|chroma/i.test(it.name || '');
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'video',
                duration: info.duration || 5, width: info.width || 1080, height: info.height || 1920,
                fps: info.fps || 30, hasAudio: !!info.hasAudio,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false,
                chromaKey: isGreen, chromaColor: '#00ff00', chromaSim: 0.28, chromaSmooth: 0.10,
            };
            if (!ex) setMediaList((l) => [...l, m]);
            const ph = player.playhead.get();
            addMediaToTimeline(m, { t: ph });
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2200);
        } else if (it.kind === 'image' && it.path) {
            let actualPath = it.path;
            try {
                const res = await invoke('resolve-path', it.path);
                if (res) actualPath = res;
            } catch (_) {}
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'image',
                duration: 0, width: 256, height: 256, fps: 0, hasAudio: false,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false
            };
            if (!ex) setMediaList((l) => [...l, m]);
            const ph = player.playhead.get();
            addMediaToTimeline(m, { t: ph });
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2200);
        }
    }, [apply, addMediaToTimeline, placeItem, setMediaList, toast]);

    const dropLibraryItem = useCallback(async (it, trackId, t) => {
        if (!it) return;
        if (it.kind === 'audio' && it.path) {
            const info = await invoke('probe-media', it.path);
            if (!info?.ok) return toast('Ses dosyası okunamıyor.', 'error');
            const actualPath = info.realPath || it.path;
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'audio',
                duration: info.duration, width: 0, height: 0, fps: 0, hasAudio: true,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false
            };
            if (!ex) setMediaList((l) => [...l, m]);
            addMediaToTimeline(m, { trackId, t });
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2000);
        } else if (it.kind === 'video' && it.path) {
            const info = await invoke('probe-media', it.path);
            if (!info?.ok) return toast('Video dosyası okunamıyor.', 'error');
            const actualPath = info.realPath || it.path;
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const isGreen = /green|ye[sş]il|chroma/i.test(it.name || '');
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'video',
                duration: info.duration || 5, width: info.width || 1080, height: info.height || 1920,
                fps: info.fps || 30, hasAudio: !!info.hasAudio,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false,
                chromaKey: isGreen, chromaColor: '#00ff00', chromaSim: 0.28, chromaSmooth: 0.10,
            };
            if (!ex) setMediaList((l) => [...l, m]);
            addMediaToTimeline(m, { trackId, t });
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2000);
        } else if (it.kind === 'image' && it.path) {
            let actualPath = it.path;
            try {
                const res = await invoke('resolve-path', it.path);
                if (res) actualPath = res;
            } catch (_) {}
            const ex = mediaRef.current.find((m) => m.path === actualPath || m.path === it.path);
            const m = ex || {
                id: uid('lib'), path: actualPath, name: it.name, kind: 'image',
                duration: 0, width: 256, height: 256, fps: 0, hasAudio: false,
                url: toFileUrl(actualPath),
                peaks: null, barsPerSec: 1, thumb: null, missing: false
            };
            if (!ex) setMediaList((l) => [...l, m]);
            addMediaToTimeline(m, { trackId, t });
            toast(`"${it.name}" zaman çizelgesine eklendi.`, 'ok', 2000);
        }
    }, [addMediaToTimeline, setMediaList, toast]);

    const addLibItem = useCallback(async (kind) => {
        if (!available) return;
        const added = await invoke('library-add', kind);
        if (added?.length) {
            setLibItems((prev) => {
                const next = [...prev];
                for (const it of added) {
                    const url = toFileUrl(it.path);
                    if (!next.find((x) => x.id === it.id)) next.push({ ...it, url });
                }
                return next;
            });
            toast(`${added.length} öğe kütüphaneye eklendi.`, 'ok');
        }
    }, [toast]);

    const removeLibItem = useCallback(async (id) => {
        const ok = await invoke('library-remove', id);
        if (ok) setLibItems((prev) => prev.filter((x) => x.id !== id));
    }, []);


    /* ---------------------------------------------------------------- dışa aktarma */
    const openExport = useCallback(async () => {
        if (!buildProgram(projectRef.current).entries.length) return toast('Önce zaman çizelgesine bir video ekle.', 'error');
        setResult(null); setError(null); setShowExport(true);
        if (available && !encoders.length) {
            const list = await invoke('detect-encoders');
            if (list?.length) { setEncoders(list); setExp((e) => (list.find((x) => x.id === e.encoder) ? e : { ...e, encoder: list[0].id })); }
        }
    }, [encoders.length, toast]);

    const startExport = useCallback(async () => {
        setError(null); setResult(null); setRendering(true); setProgress({ pct: 0, eta: null, speed: 0 });
        player.pause();
        try {
            if (!available) throw new Error('Render yalnızca masaüstü uygulamasında çalışır.');
            const spec = await buildRenderSpec({ project: projectRef.current, media: mediaRef.current, exp: expRef.current });
            const res = await invoke('start-render', spec);
            if (!res || res.canceled) { /* kullanıcı vazgeçti */ }
            else if (res.error) setError(res.error);
            else if (res.success) { setResult(res); toast('Render tamamlandı.', 'ok'); }
        } catch (e) { setError(e.message || String(e)); }
        finally { setRendering(false); }
    }, [toast]);

    const toggleFullscreen = useCallback(() => {
        setIsFullscreen((prev) => {
            const next = !prev;
            if (next) {
                if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                    document.documentElement.requestFullscreen().catch(() => {});
                }
            } else {
                if (document.fullscreenElement && document.exitFullscreen) {
                    document.exitFullscreen().catch(() => {});
                }
            }
            return next;
        });
    }, []);

    useEffect(() => {
        const onFsChange = () => {
            if (!document.fullscreenElement) {
                setIsFullscreen(false);
            }
        };
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    /* ---------------------------------------------------------------- klavye */
    useEffect(() => {
        const isField = (t) => t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'color', 'button'].includes(t.type)));
        const down = (e) => {
            if (isField(e.target)) {
                if (e.key === 'Escape') {
                    e.target.blur();
                }
                return;
            }
            const onRange = e.target && e.target.tagName === 'INPUT';
            const sc = shortcutsRef.current || {};
            const k = (e.key || '').toLowerCase();
            const code = e.code || '';

            // Oynatma (Space)
            if (matchesShortcut(e, sc.playToggle || 'Space') || code === 'Space' || e.key === ' ') {
                e.preventDefault();
                if (!e.repeat) player.toggle();
                return;
            }

            // Geri / İleri Al (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z)
            if (matchesShortcut(e, sc.undo || 'Ctrl+Z') || (e.ctrlKey && !e.shiftKey && (k === 'z' || code === 'KeyZ'))) {
                e.preventDefault();
                dispatch({ type: 'undo' });
                return;
            }
            if (matchesShortcut(e, sc.redo || 'Ctrl+Y') || (e.ctrlKey && (k === 'y' || code === 'KeyY' || (e.shiftKey && (k === 'z' || code === 'KeyZ'))))) {
                e.preventDefault();
                dispatch({ type: 'redo' });
                return;
            }

            // Proje Kaydet / Aç (Ctrl+S, Ctrl+O)
            if (matchesShortcut(e, sc.save || 'Ctrl+S') || (e.ctrlKey && (k === 's' || code === 'KeyS'))) {
                e.preventDefault();
                saveProject(e.shiftKey);
                return;
            }
            if (matchesShortcut(e, sc.open || 'Ctrl+O') || (e.ctrlKey && (k === 'o' || code === 'KeyO'))) {
                e.preventDefault();
                openProject();
                return;
            }

            // Klip İşlemleri: Çoğalt (Ctrl+D), Birleştir (Ctrl+M), Tümünü Seç (Ctrl+A), Böl (S)
            if (matchesShortcut(e, sc.duplicate || 'Ctrl+D') || (e.ctrlKey && (k === 'd' || code === 'KeyD'))) {
                e.preventDefault();
                duplicateSelected();
                return;
            }
            if (matchesShortcut(e, sc.merge || 'Ctrl+M') || (e.ctrlKey && (k === 'm' || code === 'KeyM'))) {
                e.preventDefault();
                mergeItems(selectedRef.current);
                return;
            }
            if (matchesShortcut(e, sc.selectAll || 'Ctrl+A') || (e.ctrlKey && (k === 'a' || code === 'KeyA'))) {
                e.preventDefault();
                setSelected(projectRef.current.items.map((i) => i.id));
                return;
            }
            if (matchesShortcut(e, sc.split || 'S') || (!e.ctrlKey && !e.altKey && !e.metaKey && (k === 's' || code === 'KeyS'))) {
                e.preventDefault();
                splitAtPlayhead();
                return;
            }

            // Ripple Trim Solu Kes & Kapat (Q)
            if (matchesShortcut(e, sc.rippleTrimLeft || 'Q') || (!e.ctrlKey && !e.altKey && !e.metaKey && (k === 'q' || code === 'KeyQ'))) {
                e.preventDefault();
                rippleTrimAtPlayhead('left');
                return;
            }

            // Tam Ekran Önizleme (F veya ESC)
            if (matchesShortcut(e, sc.toggleFullscreen || 'F') || (!e.ctrlKey && !e.altKey && !e.metaKey && (k === 'f' || code === 'KeyF'))) {
                e.preventDefault();
                toggleFullscreen();
                return;
            }
            if (e.key === 'Escape' && isFullscreen) {
                e.preventDefault();
                toggleFullscreen();
                return;
            }

            // Ripple Trim Sağı Kes & Kapat (W)
            if (matchesShortcut(e, sc.rippleTrimRight || 'W') || (!e.ctrlKey && !e.altKey && !e.metaKey && (k === 'w' || code === 'KeyW'))) {
                e.preventDefault();
                rippleTrimAtPlayhead('right');
                return;
            }

            // Silme (Ripple / Standart: Delete, Backspace)
            if (matchesShortcut(e, sc.rippleDelete || 'Shift+Delete') || (e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace' || code === 'Delete' || code === 'Backspace'))) {
                e.preventDefault();
                deleteSelected(true);
                return;
            }
            if (matchesShortcut(e, sc.delete || 'Delete') || (!e.shiftKey && !e.ctrlKey && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace' || code === 'Delete' || code === 'Backspace'))) {
                if (!onRange) {
                    e.preventDefault();
                    deleteSelected(false);
                    return;
                }
            }

            // Kare Kare Hassas Gezinme (Klibin gerçek FPS'ine göre adımlama, örn: 60fps = 0.0166s)
            const activeVideo = mediaRef.current.find((m) => m.kind === 'video');
            const frameStep = 1 / (activeVideo?.fps || 60);

            if (matchesShortcut(e, sc.jumpBack || 'Shift+ArrowLeft') || (e.shiftKey && (e.key === 'ArrowLeft' || code === 'ArrowLeft'))) {
                e.preventDefault();
                player.seek(player.playhead.get() - 1);
                return;
            }
            if (matchesShortcut(e, sc.jumpForward || 'Shift+ArrowRight') || (e.shiftKey && (e.key === 'ArrowRight' || code === 'ArrowRight'))) {
                e.preventDefault();
                player.seek(player.playhead.get() + 1);
                return;
            }
            if (matchesShortcut(e, sc.stepBack || 'ArrowLeft') || (!e.shiftKey && (e.key === 'ArrowLeft' || code === 'ArrowLeft'))) {
                e.preventDefault();
                player.seek(player.playhead.get() - frameStep);
                return;
            }
            if (matchesShortcut(e, sc.stepForward || 'ArrowRight') || (!e.shiftKey && (e.key === 'ArrowRight' || code === 'ArrowRight'))) {
                e.preventDefault();
                player.seek(player.playhead.get() + frameStep);
                return;
            }

            if (matchesShortcut(e, sc.seekStart || 'Home') || e.key === 'Home' || code === 'Home') {
                e.preventDefault();
                player.seek(0);
                return;
            }
            if (matchesShortcut(e, sc.seekEnd || 'End') || e.key === 'End' || code === 'End') {
                e.preventDefault();
                player.seek(player.duration);
                return;
            }
            if (matchesShortcut(e, sc.zoomIn || '+') || e.key === '=' || e.key === '+' || code === 'NumpadAdd') {
                e.preventDefault();
                setPxPerSec((p) => clamp(p * 1.3, 4, 600));
                return;
            }
            if (matchesShortcut(e, sc.zoomOut || '-') || e.key === '-' || e.key === '_' || code === 'NumpadSubtract') {
                e.preventDefault();
                setPxPerSec((p) => clamp(p / 1.3, 4, 600));
                return;
            }
            if (matchesShortcut(e, sc.escape || 'Escape') || e.key === 'Escape' || code === 'Escape') {
                e.preventDefault();
                setSelected([]);
                return;
            }

            if (license.isAdmin && e.ctrlKey && e.shiftKey && (k === 'l' || k === 'a' || code === 'KeyL' || code === 'KeyA')) {
                e.preventDefault();
                setShowAdminModal((v) => !v);
            }
        };
        const up = (e) => {
            if ((e.code === 'Space' || e.key === ' ') && !isField(e.target)) e.preventDefault();
        };
        window.addEventListener('keydown', down, { capture: true });
        window.addEventListener('keyup', up, { capture: true });
        return () => {
            window.removeEventListener('keydown', down, { capture: true });
            window.removeEventListener('keyup', up, { capture: true });
        };
    }, [saveProject, openProject, duplicateSelected, mergeItems, splitAtPlayhead, rippleTrimAtPlayhead, deleteSelected, license.isAdmin]);

    /* ---------------------------------------------------------------- dosya sürükle-bırak */
    const onDragOver = (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); };
    const onDrop = (e) => {
        if (!e.dataTransfer.files?.length) return;
        e.preventDefault();
        const paths = [...e.dataTransfer.files].map(pathOfFile).filter(Boolean);
        if (paths.length) importPaths(paths);
        else toast('Dosya yolu okunamadı; "İçe aktar" düğmesini kullan.', 'error');
    };

    const startResizeTl = (e) => { const h0 = tlH; startDrag(e, (_, dy) => setTlH(clamp(h0 - dy, 190, 620))); };
    const empty = media.length === 0 && project.items.length === 0;
    const fmt = project.settings.outputFormat;

    return (
        <div onDragOver={onDragOver} onDrop={onDrop} className="flex flex-col h-screen w-screen bg-[#0a0b10] text-slate-200 font-sans select-none overflow-hidden">
            {/* ÜœST BAR */}
            <header className="h-13 bg-[#0d0e13] border-b border-[#1b1c23] flex items-center justify-between px-4 shrink-0 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <img src={logoPng} alt="WispFlow" className="w-7 h-7 rounded-lg border border-[#232532] object-cover shrink-0" />
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="font-extrabold text-white tracking-tight text-[15px]">Wisp<span className="text-[#a78bfa] font-black">Flow</span></span>
                            <button
                                type="button"
                                onClick={() => {
                                    if (updateInfo && updateInfo.version !== CURRENT_VERSION) {
                                        setUpdateModal({ mode: 'available', data: updateInfo });
                                    } else if (updateInfo) {
                                        setUpdateModal({ mode: 'whats-new', data: updateInfo });
                                    } else {
                                        toast('WispFlow v' + CURRENT_VERSION + ' sürümünüz güncel!', 'ok');
                                    }
                                }}
                                title="Sürüm bilgisi / Güncellemeleri denetle"
                                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border transition cursor-pointer flex items-center gap-1 ${
                                    updateInfo && updateInfo.version !== CURRENT_VERSION
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30 animate-pulse'
                                        : 'bg-[#181427] text-[#c4b5fd] border-[#342852] hover:border-[#4d3b79]'
                                }`}
                            >
                                <span>v{CURRENT_VERSION}</span>
                                {updateInfo && updateInfo.version !== CURRENT_VERSION && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                            </button>
                        </div>
                        <span className="text-[10px] text-slate-400 block truncate">{projectPath ? baseName(projectPath) : 'Adsız proje'}</span>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 bg-[#121319] p-1 rounded-lg border border-[#1e2028]">
                    <Btn disabled={!hist.past.length} onClick={() => dispatch({ type: 'undo' })} title="Geri al (Ctrl+Z)" className="!px-2"><RotateCcw size={13} /></Btn>
                    <Btn disabled={!hist.future.length} onClick={() => dispatch({ type: 'redo' })} title="İleri al (Ctrl+Y)" className="!px-2"><RotateCw size={13} /></Btn>
                    <div className="h-4 w-px bg-[#333333] mx-0.5" />
                    <Btn onClick={openProject} title="Proje aç (Ctrl+O)"><FolderOpen size={13} /> Aç</Btn>
                    <Btn onClick={() => saveProject(false)} title="Kaydet (Ctrl+S)"><Save size={13} /> Kaydet</Btn>
                    <div className="h-4 w-px bg-[#333333] mx-0.5" />
                    <Btn tone="cyan" onClick={() => pickAndImport('video', false)}><Upload size={13} /> Video</Btn>
                    <Btn onClick={addZoom}><ZoomIn size={13} className="text-slate-300" /> PIP</Btn>
                    <Btn onClick={addText}><Type size={13} className="text-slate-300" /> Metin</Btn>
                    <Btn onClick={() => pickAndImport('image', true)}><ImageIcon size={13} className="text-emerald-400" /> Görsel</Btn>
                    <Btn onClick={() => pickAndImport('audio', true)}><Music size={13} className="text-rose-400" /> Ses</Btn>
                    <Btn onClick={openTranscribe}><Captions size={13} className="text-slate-300" /> Altyazı</Btn>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center bg-[#121319] p-0.5 rounded-lg border border-[#1e2028]">
                        <button onClick={() => setMonitorMode('single')} title="Tek Ekran (Merkezi Çıktı)" className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer ${monitorMode === 'single' ? 'bg-[#222432] text-white border border-[#35384c] shadow-sm' : 'text-slate-400 hover:text-slate-200 border border-transparent'}`}>
                            <Square size={12} /> Tek Ekran
                        </button>
                        <button onClick={() => setMonitorMode('dual')} title="Çift Ekran (Kaynak + Çıktı)" className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer ${monitorMode === 'dual' ? 'bg-[#222432] text-white border border-[#35384c] shadow-sm' : 'text-slate-400 hover:text-slate-200 border border-transparent'}`}>
                            <Columns size={12} /> Çift Ekran
                        </button>
                    </div>
                    <button
                        onClick={() => setShowSettings(true)}
                        title="Klavye Kısayolları ve Ayarlar"
                        className="flex items-center gap-1.5 bg-[#14151c] hover:bg-[#1e202a] text-slate-300 border border-[#232532] px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                    >
                        <Keyboard size={13} className="text-slate-300" />
                        <span>Kısayollar</span>
                    </button>
                    {license.isAdmin && (
                        <button
                            onClick={() => setShowAdminModal(true)}
                            title="Cihaz & Lisans Yönetimi (Admin)"
                            className="flex items-center gap-1.5 bg-[#171926] hover:bg-[#202334] text-slate-300 border border-[#2b2f44] px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                        >
                            <ShieldCheck size={14} className="text-slate-300" />
                            <span>Cihazlar</span>
                        </button>
                    )}
                    {(fmt === 'vertical' || fmt === '9:16') && <Btn active={safeZone} onClick={() => setSafeZone((v) => !v)} title="Reels/Shorts arayüz güvenli alanı"><ShieldAlert size={13} /> Güvenli alan</Btn>}
                    <button onClick={openExport} className="flex items-center gap-1.5 bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-[0.98] text-white font-extrabold text-xs px-3.5 py-1.5 rounded-lg transition cursor-pointer select-none shadow-[0_2px_12px_rgba(124,58,237,0.35)]">
                        <Download size={13} className="text-white stroke-[2.5]" />
                        <span>Dışa Aktar</span>
                    </button>
                </div>
            </header>

            {restoreJson && !project.items.length && (
                <div className="bg-[#2a2218]/70 border-b border-[#C8A96E]/30 px-4 py-1.5 text-xs text-[#F5EDD8] flex items-center justify-between shrink-0">
                    <span>Önceki oturumdan kaydedilmemiş bir proje bulundu.</span>
                    <span className="flex gap-2">
                        <button onClick={() => loadProjectJson(restoreJson, null)} className="px-2.5 py-0.5 rounded bg-[#C8A96E] text-black font-bold cursor-pointer">Geri yükle</button>
                        <button onClick={() => setRestoreJson(null)} className="px-2.5 py-0.5 rounded border border-[#C8A96E]/40 cursor-pointer">Yoksay</button>
                    </span>
                </div>
            )}

            {/* ANA ALAN */}
            <div className="flex flex-1 min-h-0">
                <LeftPanel project={project} apply={apply} media={media} usage={usage}
                    libItems={libItems} libManage={libManage} setLibManage={setLibManage}
                    onUseLibItem={useLibItem} onAddLibItem={addLibItem} onRemoveLibItem={removeLibItem}
                    onImport={() => pickAndImport('any', false)} onAddMedia={(m) => addMediaToTimeline(m)} onRemoveMedia={removeMedia}
                    player={player} />

                <main className="flex-1 min-w-0 flex flex-col p-3 gap-2 relative bg-[#0b0c10]">
                    <div className="flex-1 min-h-0 flex gap-4">
                        {monitorMode === 'dual' && (
                            <div className="flex-1 min-w-0 flex flex-col">
                                <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1.5 px-1"><Film size={13} className="text-[#a78bfa]" /> Kaynak Monitör</div>
                                <SourceMonitor player={player} project={project} mediaMap={mediaMap} selected={selected} setSelected={setSelected} apply={apply} endGroup={endGroup} />
                            </div>
                        )}
                        <div className={`flex-1 min-w-0 flex flex-col ${monitorMode === 'single' ? 'max-w-2xl mx-auto w-full' : ''}`}>
                            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5 px-1">
                                <div className="flex items-center gap-1.5"><Smartphone size={13} className="text-[#a78bfa]" /> Çıktı Önizleme ({normalizeFormat(fmt)})</div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={toggleFullscreen}
                                        title="Tam Ekran Önizleme (F)"
                                        className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white bg-[#14151e] hover:bg-[#20222f] px-2 py-0.5 rounded-md border border-[#2b2d3d] cursor-pointer transition"
                                    >
                                        <Maximize2 size={11} className="text-amber-400" /> Tam Ekran (F)
                                    </button>
                                    {monitorMode === 'single' && <span className="text-[10px] text-slate-500 font-mono">WispFlow Preview</span>}
                                </div>
                            </div>
                            <OutputMonitor player={player} project={project} mediaMap={mediaMap} selected={selected} setSelected={setSelected} apply={apply} endGroup={endGroup} safeZone={safeZone} isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
                        </div>
                    </div>

                    <div className="flex items-center justify-center gap-2 bg-[#121319] px-3.5 py-1.5 rounded-lg border border-[#1e2028] self-center">
                        <button onClick={() => player.seek(0)} title="Başa (Home)" className="text-slate-400 hover:text-white cursor-pointer p-1"><SkipBack size={16} /></button>
                        <button onClick={() => player.seek(player.playhead.get() - 1 / 30)} title="Bir kare geri (â†)" className="text-slate-400 hover:text-white cursor-pointer p-1"><ChevronLeft size={17} /></button>
                        <PlayButton />
                        <button onClick={() => player.seek(player.playhead.get() + 1 / 30)} title="Bir kare ileri (→)" className="text-slate-400 hover:text-white cursor-pointer p-1"><ChevronRight size={17} /></button>
                        <button onClick={() => player.seek(player.duration)} title="Sona (End)" className="text-slate-400 hover:text-white cursor-pointer p-1"><SkipForward size={16} /></button>
                        <TimeReadout />
                        <div className="h-4 w-px bg-slate-800 mx-1" />
                        <button onClick={toggleFullscreen} title="Tam Ekran Önizleme (F)" className="text-slate-400 hover:text-amber-400 cursor-pointer p-1 transition">
                            <Maximize2 size={16} />
                        </button>
                    </div>

                    {empty && (
                        <div className="absolute inset-3 flex items-center justify-center pointer-events-none">
                            <div onClick={() => pickAndImport('video', false)} className="pointer-events-auto cursor-pointer text-center bg-[#1c1c1c]/95 border border-dashed border-[#2b2d3d] hover:border-slate-400 rounded-2xl px-12 py-8 shadow-2xl">
                                <Upload size={36} className="mx-auto mb-3 text-slate-300" />
                                <p className="text-sm font-bold text-slate-200">Kurguya başlamak için video seç</p>
                                <p className="text-[11px] text-slate-500 mt-1">veya dosyaları buraya sürükleyip bırak</p>
                            </div>
                        </div>
                    )}
                </main>

                <aside className="w-80 bg-[#1e1e1e] border-l border-[#2a2a2a] p-3.5 flex flex-col gap-3 overflow-y-auto shrink-0">
                    <div className="flex items-center gap-2 border-b border-[#2a2a2a] pb-2.5">
                        <Sliders size={15} className="text-amber-400" />
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Özellikler</h2>
                    </div>
                    <Inspector project={project} selected={selected} mediaMap={mediaMap} apply={apply} onDelete={deleteSelected} onDuplicate={duplicateSelected} onMerge={mergeItems} onDetachAudio={detachAudioSelected} />
                </aside>
            </div>

            {/* ZAMAN ÇİZELGESİ */}
            <div onPointerDown={startResizeTl} className="h-1.5 bg-[#333333]/60 hover:bg-slate-400 cursor-row-resize shrink-0" />
            <footer style={{ height: tlH }} className="bg-[#0f1016] border-t border-[#222430] shrink-0 min-h-0">
                <Timeline
                    shortcuts={shortcuts}
                    player={player} project={project} media={media} mediaMap={mediaMap} selected={selected} setSelected={setSelected}
                    apply={apply} endGroup={endGroup} pxPerSec={pxPerSec} setPxPerSec={setPxPerSec} snap={snap} setSnap={setSnap}
                    onDropMedia={dropMedia} onDropLibraryItem={dropLibraryItem} onSplit={splitAtPlayhead} onMerge={mergeItems} onDelete={deleteSelected} onDuplicate={duplicateSelected}
                    onDetachAudio={detachAudioSelected}
                    onOpenSilenceCut={() => setShowSilenceModal(true)}
                    onAddTrack={addTrack} onTrackPatch={patchTrack} onDeleteTrack={deleteTrack} onReorderTracks={reorderTracks}
                />
            </footer>

            <SilenceCutModal
                open={showSilenceModal}
                onClose={() => setShowSilenceModal(false)}
                selectedItem={(() => {
                    if (selected.length === 1) {
                        return project.items.find((i) => i.id === selected[0] && (i.type === 'video' || i.type === 'audio')) || null;
                    }
                    return null;
                })()}
                media={media}
                project={project}
                apply={apply}
                setSelected={setSelected}
                toast={toast}
            />

            <TranscribeModal
                open={showTranscribe}
                onClose={() => setShowTranscribe(false)}
                videoPath={(() => {
                    const selIt = selected.length ? project.items.find((i) => selected.includes(i.id) && i.type === 'video') : null;
                    const target = selIt || project.items.find((i) => i.type === 'video');
                    return target ? (mediaMap.get(target.mediaId) || {}).path : null;
                })()}
                videoItem={(() => {
                    const selIt = selected.length ? project.items.find((i) => selected.includes(i.id) && i.type === 'video') : null;
                    return selIt || project.items.find((i) => i.type === 'video') || null;
                })()}
                onResult={(segs, vi) => { onTranscribeResult(segs, vi); setShowTranscribe(false); }}
            />
            <ExportModal
                open={showExport} onClose={() => !rendering && setShowExport(false)} project={project} duration={duration} stats={stats}
                exp={exp} setExp={setExp} encoders={encoders} setFormat={(f) => apply((p) => patchSettings(p, { outputFormat: f }), 's:fmt', 400)}
                rendering={rendering} progress={progress} result={result} error={error}
                onStart={startExport} onCancel={() => invoke('cancel-render')} onReveal={(p) => invoke('reveal-file', p)}
            />
            {!license.loading && !license.activated && (
                <ActivationModal
                    hwid={license.hwid}
                    onActivateSuccess={() => {
                        setLicense((l) => ({ ...l, activated: true }));
                        toast('WispFlow başarıyla etkinleştirildi! Hoş geldiniz.', 'ok');
                    }}
                />
            )}
            {license.isAdmin && <AdminDevicesModal open={showAdminModal} onClose={() => setShowAdminModal(false)} toast={toast} />}
            <SettingsModal
                open={showSettings}
                onClose={() => setShowSettings(false)}
                shortcuts={shortcuts}
                onSaveShortcuts={(sc) => setShortcuts(sc)}
                toast={toast}
            />
            {updateModal && (
                <UpdateModal
                    update={updateModal.data}
                    mode={updateModal.mode}
                    onClose={handleCloseUpdateModal}
                    onOpenLink={handleOpenUpdateLink}
                />
            )}
            <Toasts items={toasts} dismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
        </div>
    );
}

