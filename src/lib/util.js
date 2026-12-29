export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let _n = 0;
export const uid = (p = 'id') => `${p}-${Date.now().toString(36)}${(_n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function fmtTime(t, withMs = true) {
    if (t === undefined || t === null || Number.isNaN(t)) return withMs ? '00:00.0' : '00:00';
    const neg = t < 0; t = Math.abs(t);
    const m = Math.floor(t / 60).toString().padStart(2, '0');
    const s = Math.floor(t % 60).toString().padStart(2, '0');
    const d = Math.floor((t % 1) * 10);
    return `${neg ? '-' : ''}${m}:${s}${withMs ? '.' + d : ''}`;
}

export function fmtDuration(sec) {
    if (sec === null || sec === undefined || !isFinite(sec)) return '--';
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}sa ${m}dk` : m ? `${m}dk ${s}sn` : `${s}sn`;
}

export function hexToRgba(hex, alpha = 1) {
    const h = String(hex || '#000000').replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const toFileUrl = (p) => {
    if (!p) return '';
    if (typeof window !== 'undefined' && window.electronAPI) {
        return `wispflow-media://local/?p=${encodeURIComponent(String(p))}`;
    }
    const norm = p.replace(/\\/g, '/');
    const enc = norm.split('/').map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg))).join('/');
    return enc.startsWith('/') ? `file://${enc}` : `file:///${enc}`;
};

export const baseName = (p) => String(p || '').split(/[\\/]/).pop();

/** Cetvel için "güzel" adım seç (saniye) */
const STEPS = [0.04, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
export function niceStep(minSec) {
    for (const s of STEPS) if (s >= minSec) return s;
    return STEPS[STEPS.length - 1];
}

/** Basit store — React dışı yüksek frekanslı değerler (playhead) için */
export function createStore(initial) {
    let value = initial;
    const subs = new Set();
    return {
        get: () => value,
        set: (v) => { if (v === value) return; value = v; subs.forEach((f) => f()); },
        subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    };
}

export function debounce(fn, ms) {
    let h;
    const d = (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); };
    d.cancel = () => clearTimeout(h);
    return d;
}

/** Pointer ile sürükleme: onMove(dx, dy, event), bırakınca onEnd() */
let _gesture = 0;
export const newGesture = () => `g${++_gesture}`;
/** preventDefault odağı bırakmadığı için, sürüklemeden önce açık metin kutusundan çık */
export const blurActive = () => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); };

export function startDrag(e, onMove, onEnd) {
    blurActive();
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    const mv = (ev) => onMove(ev.clientX - sx, ev.clientY - sy, ev);
    const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        onEnd && onEnd();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
}
