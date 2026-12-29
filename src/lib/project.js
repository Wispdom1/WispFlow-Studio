import { clamp, uid } from './util.js';

/* ------------------------------------------------------------------ sabitler */
export const ASPECT_RATIOS = {
    // Masaüstü / PC & Sinema (Yatay)
    '16:9':   { id: '16:9',   label: '16:9',   category: 'pc',    refW: 1920, preview: [960, 540],  sizes: { 'Taslak': [960, 540],  '1080p': [1920, 1080], '2K': [2560, 1440], '4K': [3840, 2160] } },
    '4:3':    { id: '4:3',    label: '4:3',    category: 'pc',    refW: 1440, preview: [720, 540],  sizes: { 'Taslak': [720, 540],  '1080p': [1440, 1080], '2K': [1920, 1440], '4K': [2880, 2160] } },
    '2.35:1': { id: '2.35:1', label: '2.35:1', category: 'pc',    refW: 1920, preview: [960, 408],  sizes: { 'Taslak': [960, 408],  '1080p': [1920, 816],  '2K': [2560, 1088], '4K': [3840, 1634] } },
    '2:1':    { id: '2:1',    label: '2:1',    category: 'pc',    refW: 1920, preview: [960, 480],  sizes: { 'Taslak': [960, 480],  '1080p': [1920, 960],  '2K': [2560, 1280], '4K': [3840, 1920] } },
    '1.85:1': { id: '1.85:1', label: '1.85:1', category: 'pc',    refW: 1998, preview: [960, 518],  sizes: { 'Taslak': [960, 518],  '1080p': [1998, 1080], '2K': [2664, 1440], '4K': [3996, 2160] } },

    // Telefon / Mobil & Kare
    '9:16':   { id: '9:16',   label: '9:16',   category: 'phone', refW: 1080, preview: [540, 960],  sizes: { 'Taslak': [540, 960],  '1080p': [1080, 1920], '2K': [1440, 2560], '4K': [2160, 3840] } },
    '1:1':    { id: '1:1',    label: '1:1',    category: 'phone', refW: 1080, preview: [640, 640],  sizes: { 'Taslak': [720, 720],  '1080p': [1080, 1080], '2K': [1440, 1440], '4K': [2160, 2160] } },
    '3:4':    { id: '3:4',    label: '3:4',    category: 'phone', refW: 1080, preview: [540, 720],  sizes: { 'Taslak': [540, 720],  '1080p': [1080, 1440], '2K': [1440, 1920], '4K': [2160, 2880] } },
    '4:5':    { id: '4:5',    label: '4:5',    category: 'phone', refW: 1080, preview: [540, 675],  sizes: { 'Taslak': [540, 675],  '1080p': [1080, 1350], '2K': [1440, 1800], '4K': [2160, 2700] } },
    '5.8 inç':{ id: '5.8 inç',label: '5.8 inç',category: 'phone', refW: 1125, preview: [444, 960],  sizes: { 'Taslak': [519, 1125], '1080p': [1125, 2436], '2K': [1440, 3120], '4K': [2160, 4680] } },
};

export const normalizeFormat = (f) => {
    if (!f || f === 'vertical') return '9:16';
    if (f === 'horizontal') return '16:9';
    return ASPECT_RATIOS[f] ? f : '9:16';
};

export const isVerticalFormat = (f) => {
    const norm = normalizeFormat(f);
    const item = ASPECT_RATIOS[norm];
    return item ? (item.preview[1] > item.preview[0]) : true;
};

// Yazı/kenarlık gibi px değerleri bu referans genişliğe göre tanımlanır (çözünürlükten bağımsız, WYSIWYG)
export const REF_W = { vertical: 1080, horizontal: 1920 };
for (const [k, d] of Object.entries(ASPECT_RATIOS)) REF_W[k] = d.refW;

export const OUTPUT_SIZES = {
    'Taslak': { vertical: [540, 960], horizontal: [960, 540] },
    '1080p': { vertical: [1080, 1920], horizontal: [1920, 1080] },
    '2K': { vertical: [1440, 2560], horizontal: [2560, 1440] },
    '4K': { vertical: [2160, 3840], horizontal: [3840, 2160] },
};
for (const [rKey, resObj] of Object.entries(OUTPUT_SIZES)) {
    for (const [fKey, data] of Object.entries(ASPECT_RATIOS)) {
        resObj[fKey] = data.sizes[rKey];
    }
}
export const TRACK_H = { video: 78, audio: 58, overlay: 46 };
export const ITEM_TRACK_TYPE = { video: 'video', audio: 'audio', zoom: 'overlay', text: 'overlay', image: 'overlay' };
export const MIN_DUR = 0.01;
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export const defaultTracks = () => [
    { id: 'track-fx', name: 'FX / Büyüteç (PIP)', type: 'overlay', visible: true, locked: false },
    { id: 'track-v2', name: 'V2 Metin & Görsel', type: 'overlay', visible: true, locked: false },
    { id: 'track-v1', name: 'V1 Ana Video + Ses', type: 'video', visible: true, locked: false },
    { id: 'track-a1', name: 'A1 Müzik / Ses', type: 'audio', visible: true, locked: false },
];

export const defaultSettings = () => ({
    layoutMode: 'serbest',   // 'kamera-oyun' | 'sadece-oyun'
    outputFormat: 'vertical',    // 'vertical' | 'horizontal'
    blur: 25,                    // arka plan blur (1080 genişlikte px)
    bgDim: 0.35,                 // arka plan kararma
    camBox: { x: 0.04, y: 0.06, w: 0.26 }, // kaynak kareye oranla; yükseklik kadraja kilitli türetilir
    gameFocus: 0.5,              // dikey kadrajda oyun alanının yatay odağı
    camRatio: 0.34,              // dikey kadrajda kamera bölgesinin yükseklik oranı
    gameFit: 'fit',              // 'fit' = oyunun tamamı görünür (bulanık zemin) · 'cover' = alanı doldur, yanlar kırpılır
});

export const createProject = () => ({ version: 2, settings: defaultSettings(), tracks: defaultTracks(), items: [] });

/* ------------------------------------------------------------------ öğe üreticileri */
export function createVideoItem(media, trackId, start) {
    return {
        id: uid('clip'), type: 'video', trackId, mediaId: media.id, name: media.name,
        timelineStart: start, duration: media.duration, sourceStart: 0,
        speed: 1, volume: 1, look: 'none', shake: 0, flash: 0,
        videoX: 0.5, videoY: 0.5, videoScale: 1.0, videoRot: 0,
        chromaKey: !!media.chromaKey, chromaColor: media.chromaColor || '#00ff00',
        chromaSim: media.chromaSim ?? 0.28, chromaSmooth: media.chromaSmooth ?? 0.10,
        fadeIn: 0, fadeOut: 0,
        sharpen: 0, saturation: 100, brightness: 0, contrast: 100, temperature: 0,
    };
}
export function createAudioItem(media, trackId, start) {
    return { id: uid('aud'), type: 'audio', trackId, mediaId: media.id, name: media.name, timelineStart: start, duration: media.duration, sourceStart: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0.5 };
}
export function createImageItem(media, trackId, start) {
    return {
        id: uid('img'), type: 'image', trackId, mediaId: media.id, name: media.name,
        timelineStart: start, duration: 5, x: 0.5, y: 0.3, width: 0.32, rotation: 0, opacity: 100,
        fadeIn: 0.15, fadeOut: 0.15, anim: 'pop', animDur: 0.4,
        chromaKey: false, chromaColor: '#00ff00', chromaSim: 0.28, chromaSmooth: 0.10,
        sharpen: 0, saturation: 100, brightness: 0, contrast: 100, temperature: 0,
    };
}
export function createTextItem(trackId, start) {
    return {
        id: uid('text'), type: 'text', trackId, name: 'Metin', text: 'Metin Gir', timelineStart: start, duration: 4,
        x: 0.5, y: 0.78, fontSize: 84, fontFamily: 'Impact, sans-serif', color: '#ffffff', bold: true, italic: false,
        hasBg: false, bgColor: '#06b6d4', bgOpacity: 0.85, bgPadding: 18, bgRadius: 14,
        strokeWidth: 6, strokeColor: '#000000', shadowBlur: 14, shadowColor: '#000000',
        rotation: 0, letterSpacing: 1, opacity: 100, fadeIn: 0.12, fadeOut: 0.12,
        anim: 'pop', animDur: 0.45,
    };
}
export function createZoomItem(trackId, start) {
    return {
        id: uid('zoom'), type: 'zoom', trackId, name: 'PIP Büyüteç', timelineStart: start, duration: 4,
        srcBox: { x: 0.38, y: 0.36, w: 0.24, h: 0.28 },
        outBox: { x: 0.08, y: 0.62, w: 0.84 },
        borderColor: '#06b6d4', borderWidth: 5,
    };
}

/* ------------------------------------------------------------------ seçiciler */
export const itemEnd = (it) => it.timelineStart + it.duration;
export const trackOf = (project, id) => project.tracks.find((t) => t.id === id);
export const trackIndex = (project, id) => project.tracks.findIndex((t) => t.id === id);
export const isOverlayType = (type) => type === 'zoom' || type === 'text' || type === 'image';

export function activeVideoItemsAt(project, t) {
    if (!project || !project.items) return [];
    const list = [];
    for (const it of project.items) {
        if (it.type !== 'video') continue;
        if (!isActiveAt(it, t)) continue;
        const tr = trackOf(project, it.trackId);
        if (!tr || !tr.visible) continue;
        const idx = trackIndex(project, it.trackId);
        list.push({ it, idx });
    }
    // Katman sırası: Zaman çizelgesinde alttaki katman (büyük idx) taban video, üstteki katmanlar (küçük idx) overlay
    list.sort((a, b) => (b.idx - a.idx) || (a.it.timelineStart - b.it.timelineStart) || a.it.id.localeCompare(b.it.id));
    return list.map((x) => x.it);
}

export function isOverlayVideo(project, item) {
    if (!project || item.type !== 'video') return false;
    const vTracks = (project.tracks || []).filter((t) => t.type === 'video');
    if (!vTracks.length) return false;
    const baseTrack = [...vTracks].sort((a, b) => trackIndex(project, b.id) - trackIndex(project, a.id))[0];
    const baseIdx = trackIndex(project, baseTrack.id);
    const itemIdx = trackIndex(project, item.trackId);
    return itemIdx < baseIdx;
}

/** Program: taban video katmanındaki klipler zinciri */
export function buildProgram(project) {
    const vTracks = (project.tracks || []).filter((t) => t.type === 'video' && t.visible);
    const baseTrack = [...vTracks].sort((a, b) => trackIndex(project, b.id) - trackIndex(project, a.id))[0];
    const baseTrackId = baseTrack ? baseTrack.id : 'track-v1';

    let entries = project.items
        .filter((it) => it.type === 'video' && it.trackId === baseTrackId)
        .map((clip) => ({ clip, prio: 0 }));

    if (!entries.length) {
        const prio = new Map();
        project.tracks.forEach((tr, i) => { if (tr.visible && tr.type === 'video') prio.set(tr.id, i); });
        entries = project.items
            .filter((it) => it.type === 'video' && prio.has(it.trackId))
            .map((clip) => ({ clip, prio: prio.get(clip.trackId) }));
    }

    let end = 0;
    for (const it of project.items) {
        end = Math.max(end, itemEnd(it));
    }
    return { entries, end };
}

export function activeClipAt(program, t) {
    let best = null;
    for (const e of program.entries) {
        const c = e.clip;
        if (t >= c.timelineStart - 1e-9 && t < itemEnd(c) - 1e-9) {
            if (!best || e.prio < best.prio || (e.prio === best.prio && c.timelineStart > best.clip.timelineStart)) best = e;
        }
    }
    return best ? best.clip : null;
}

/** Çakışmasız segmentler (export ile önizlemenin birebir aynı mantığı) */
export function resolveSegments(program) {
    const pts = new Set([0]);
    for (const e of program.entries) { pts.add(+e.clip.timelineStart.toFixed(6)); pts.add(+itemEnd(e.clip).toFixed(6)); }
    const sorted = [...pts].sort((a, b) => a - b);
    const segs = [];
    for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i], b = sorted[i + 1];
        if (b - a < 1e-6) continue;
        const c = activeClipAt(program, (a + b) / 2);
        if (!c) continue;
        const last = segs[segs.length - 1];
        if (last && last.clip.id === c.id && Math.abs(last.t1 - a) < 1e-6) last.t1 = b;
        else segs.push({ clip: c, t0: a, t1: b });
    }
    return segs.map((s) => ({
        clipId: s.clip.id, mediaId: s.clip.mediaId, t0: s.t0, t1: s.t1,
        srcStart: s.clip.sourceStart + (s.t0 - s.clip.timelineStart) * s.clip.speed,
        speed: s.clip.speed, volume: s.clip.volume ?? 1,
    }));
}

/** Z sırası: alttaki katman önce çizilir; aynı katmanda başlangıca göre */
export function orderedOverlays(project) {
    const out = [];
    project.items.forEach((it) => {
        if (!isOverlayType(it.type)) return;
        const idx = trackIndex(project, it.trackId);
        const tr = project.tracks[idx];
        if (!tr || !tr.visible) return;
        out.push({ it, idx });
    });
    out.sort((a, b) => (b.idx - a.idx) || (a.it.timelineStart - b.it.timelineStart) || a.it.id.localeCompare(b.it.id));
    return out.map((o) => o.it);
}

export function visibleAudioItems(project) {
    return project.items.filter((it) => {
        if (it.type !== 'audio') return false;
        const tr = trackOf(project, it.trackId);
        return tr && tr.visible;
    });
}

export const isActiveAt = (it, t) => t >= it.timelineStart - 1e-9 && t < itemEnd(it) - 1e-9;

export function fadeAlpha(it, t) {
    let a = 1;
    const fi = it.fadeIn || 0, fo = it.fadeOut || 0;
    if (fi > 0) a *= clamp((t - it.timelineStart) / fi, 0, 1);
    if (fo > 0) a *= clamp((itemEnd(it) - t) / fo, 0, 1);
    return a;
}

/** Programın kaynak boyutu: zamanda ilk video kliptir; yoksa 1920x1080 */
export function programSize(program, mediaMap) {
    let first = null;
    for (const e of program.entries) if (!first || e.clip.timelineStart < first.timelineStart) first = e.clip;
    const m = first && mediaMap.get(first.mediaId);
    return { w: m?.width || 1920, h: m?.height || 1080 };
}

/* ------------------------------------------------------------------ düzenleme işlemleri (saf) */
export function splitItemAt(project, id, t) {
    const it = project.items.find((i) => i.id === id);
    if (!it) return null;
    const off = t - it.timelineStart;
    if (off < 0.01 || it.duration - off < 0.01) return null;
    const first = { ...it, duration: off };
    const second = { ...it, id: uid(it.type), timelineStart: t, duration: it.duration - off };
    if (it.sourceStart !== undefined) second.sourceStart = it.sourceStart + off * (it.speed || 1);
    if (it.fadeOut !== undefined) { first.fadeOut = 0; }
    if (it.fadeIn !== undefined) { second.fadeIn = 0; }
    return {
        project: { ...project, items: project.items.flatMap((i) => (i.id === id ? [first, second] : [i])) },
        secondId: second.id,
    };
}

export function deleteItems(project, ids, ripple = false) {
    const set = new Set(ids);
    const removed = project.items.filter((i) => set.has(i.id));
    let items = project.items.filter((i) => !set.has(i.id));
    if (ripple) {
        // sondan başa: her silinen öğe için aynı katmandaki sonraki öğeleri geri çek
        [...removed].sort((a, b) => b.timelineStart - a.timelineStart).forEach((r) => {
            const end = itemEnd(r);
            items = items.map((i) => (i.trackId === r.trackId && i.timelineStart >= end - 1e-6 ? { ...i, timelineStart: Math.max(0, i.timelineStart - r.duration) } : i));
        });
    }
    return { ...project, items };
}

export function duplicateItem(project, id) {
    const it = project.items.find((i) => i.id === id);
    if (!it) return null;
    const copy = { ...it, id: uid(it.type), timelineStart: itemEnd(it) };
    if (it.srcBox) copy.srcBox = { ...it.srcBox };
    if (it.outBox) copy.outBox = { ...it.outBox };
    return { project: { ...project, items: [...project.items, copy] }, id: copy.id };
}

export function changeSpeed(item, speed) {
    const range = item.duration * (item.speed || 1); // kaynak aralığı sabit kalsın
    return { speed, duration: Math.max(MIN_DUR, range / speed) };
}

export function maxSourceEnd(item, mediaDur) {
    if (item.sourceStart === undefined || !mediaDur) return Infinity;
    return item.timelineStart + (mediaDur - item.sourceStart) / (item.speed || 1);
}

export function trimLeftPatch(item, newStart) {
    const end = itemEnd(item);
    let min = 0;
    if (item.sourceStart !== undefined) min = Math.max(min, item.timelineStart - item.sourceStart / (item.speed || 1));
    const s = clamp(newStart, min, end - MIN_DUR);
    const patch = { timelineStart: s, duration: end - s };
    if (item.sourceStart !== undefined) patch.sourceStart = Math.max(0, item.sourceStart + (s - item.timelineStart) * (item.speed || 1));
    return patch;
}

export function trimRightPatch(item, newEnd, mediaDur) {
    const maxEnd = maxSourceEnd(item, mediaDur);
    const e = clamp(newEnd, item.timelineStart + MIN_DUR, Math.max(item.timelineStart + MIN_DUR, maxEnd));
    return { duration: e - item.timelineStart };
}

/** Mıknatıs: önce başlangıç sonra bitiş kenarını yakala */
export function snapTime(project, t, { playhead = 0, pxPerSec = 100, ignoreIds = [], enabled = true, thresholdPx = 9, extra = [] } = {}) {
    if (!enabled) return { t, guide: null };
    const th = thresholdPx / pxPerSec;
    const ign = new Set(ignoreIds);
    const pts = [0, playhead, ...extra];
    for (const it of project.items) {
        if (ign.has(it.id)) continue;
        const tr = trackOf(project, it.trackId);
        if (tr && !tr.visible) continue;
        pts.push(it.timelineStart, itemEnd(it));
    }
    let best = null, bd = th;
    for (const p of pts) { const d = Math.abs(t - p); if (d <= bd) { bd = d; best = p; } }
    return best === null ? { t, guide: null } : { t: best, guide: best };
}

export function snapRange(project, start, dur, opts) {
    const a = snapTime(project, start, opts);
    const b = snapTime(project, start + dur, opts);
    const da = a.guide === null ? Infinity : Math.abs(a.t - start);
    const db = b.guide === null ? Infinity : Math.abs(b.t - (start + dur));
    if (da === Infinity && db === Infinity) return { start, guide: null };
    return da <= db ? { start: Math.max(0, a.t), guide: a.guide } : { start: Math.max(0, b.t - dur), guide: b.guide };
}

export function canDropOn(itemType, track) {
    if (!track || track.locked) return false;
    if (ITEM_TRACK_TYPE[itemType] === track.type) return true;
    if (itemType === 'video' && track.type === 'overlay') return true;
    return false;
}

/* ------------------------------------------------------------------ geçmiş (undo / redo) */
export const createHistory = (project) => ({ past: [], present: project, future: [], group: null, groupT: 0 });

/**
 * action: {type:'apply', fn, group?, t, window?} | {type:'undo'} | {type:'redo'} | {type:'reset', project}
 * Aynı `group` anahtarı pencere içinde tekrar gelirse tek geçmiş kaydına birleştirilir
 * (sürükleme, sürgü, sayı girişi gibi sürekli değişimler için).
 */
export function historyReducer(state, action) {
    switch (action.type) {
        case 'apply': {
            const next = action.fn(state.present);
            if (!next || next === state.present) return state;
            const win = action.window ?? 900;
            const same = action.group && state.group === action.group && action.t - state.groupT < win;
            return {
                past: same ? state.past : [...state.past, state.present].slice(-150),
                present: next,
                future: [],
                group: action.group || null,
                groupT: action.t,
            };
        }
        case 'undo': {
            if (!state.past.length) return state;
            return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future], group: null, groupT: 0 };
        }
        case 'redo': {
            if (!state.future.length) return state;
            return { past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1), group: null, groupT: 0 };
        }
        case 'endGroup':
            return state.group ? { ...state, group: null } : state;
        case 'reset':
            return createHistory(action.project);
        default:
            return state;
    }
}

/* ------------------------------------------------------------------ kaydet / yükle */
export function serializeProject(project, media) {
    return JSON.stringify({
        app: 'wispflow', version: 2, project,
        media: media.filter((m) => m.path).map((m) => ({ id: m.id, path: m.path, name: m.name, kind: m.kind })),
    });
}

export function parseProject(json) {
    const raw = JSON.parse(json);
    if (!raw || (raw.app !== 'wispflow' && raw.app !== 'wispcut') || !raw.project) throw new Error('Geçersiz WispFlow proje dosyası.');
    const p = raw.project;
    const def = createProject();
    const project = {
        version: 2,
        settings: { ...def.settings, ...(p.settings || {}), camBox: { ...def.settings.camBox, ...(p.settings?.camBox || {}) } },
        tracks: Array.isArray(p.tracks) && p.tracks.length ? p.tracks : def.tracks,
        items: Array.isArray(p.items) ? p.items.filter((i) => i && i.id && i.type) : [],
    };
    return { project, media: Array.isArray(raw.media) ? raw.media : [] };
}

/* ------------------------------------------------------------------ küçük yardımcılar */
export const patchItem = (p, id, patch) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
export const patchSettings = (p, patch) => ({ ...p, settings: { ...p.settings, ...patch } });

/** Aralığı boş olan ilk kilitsiz katman (tercih edilen önce denenir); yoksa null */
export function findFreeTrack(project, trackType, start, dur, preferId) {
    const free = (tr) => !project.items.some((i) => i.trackId === tr.id && i.timelineStart < start + dur - 1e-6 && itemEnd(i) > start + 1e-6);
    const cands = project.tracks.filter((t) => t.type === trackType && !t.locked);
    return [...cands.filter((t) => t.id === preferId), ...cands.filter((t) => t.id !== preferId)].find(free) || null;
}
