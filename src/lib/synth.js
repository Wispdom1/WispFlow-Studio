/** Yerleşik SFX (WAV) ve sticker PNG üretimi — dış dosya yok, ilk açılışta kütüphaneye yazılır. */

function writeWav(samples, sr = 44100) {
    const n = samples.length;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    return new Uint8Array(buf);
}

const env = (t, a, d, s, r, dur) => {
    if (t < a) return t / a;
    if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
    if (t > dur - r) return Math.max(0, s * (dur - t) / r);
    return s;
};

function make(dur, fn) {
    const sr = 44100, n = Math.floor(sr * dur);
    const s = new Float32Array(n);
    for (let i = 0; i < n; i++) s[i] = fn(i / sr, i, sr);
    return writeWav(s, sr);
}

export const SFX_PRESETS = [
    { id: 'sfx-whoosh', name: 'Whoosh', category: 'geçiş', bytes: () => make(0.42, (t, i, sr) => {
        const u = t / 0.42; const f = 900 - 720 * u;
        return Math.sin(Math.PI * u) * 0.38 * Math.sin(2 * Math.PI * f * t) * (0.55 + 0.45 * Math.sin(i * 12.9898));
    }) },
    { id: 'sfx-hit', name: 'Vuruş', category: 'vurgu', bytes: () => make(0.28, (t) => {
        const e = env(t, 0.002, 0.04, 0.2, 0.18, 0.28);
        return e * (0.7 * Math.sin(2 * Math.PI * 70 * t) + 0.35 * (Math.random() * 2 - 1) * Math.exp(-t * 28));
    }) },
    { id: 'sfx-boom', name: 'Boom', category: 'vurgu', bytes: () => make(0.7, (t) => {
        const e = env(t, 0.004, 0.08, 0.35, 0.45, 0.7);
        return e * (0.85 * Math.sin(2 * Math.PI * (55 - 25 * t) * t) + 0.2 * (Math.random() * 2 - 1) * Math.exp(-t * 8));
    }) },
    { id: 'sfx-click', name: 'Tık', category: 'ui', bytes: () => make(0.09, (t) => {
        const e = Math.exp(-t * 70);
        return e * 0.45 * Math.sin(2 * Math.PI * 1800 * t);
    }) },
    { id: 'sfx-pop', name: 'Pop', category: 'ui', bytes: () => make(0.16, (t) => {
        const e = env(t, 0.004, 0.03, 0.15, 0.1, 0.16);
        return e * 0.5 * Math.sin(2 * Math.PI * (420 + 900 * t) * t);
    }) },
    { id: 'sfx-rise', name: 'Yükseliş', category: 'geçiş', bytes: () => make(0.85, (t) => {
        const u = t / 0.85; const f = 180 + 720 * u * u;
        return Math.sin(Math.PI * u * 0.5) * 0.32 * Math.sin(2 * Math.PI * f * t);
    }) },
    { id: 'sfx-glitch', name: 'Glitch', category: 'fx', bytes: () => make(0.22, (t, i) => {
        const g = ((i * 17) % 23) / 23;
        return (g > 0.4 ? 1 : -1) * 0.28 * Math.exp(-t * 6) * Math.sin(2 * Math.PI * (700 + g * 2400) * t);
    }) },
    { id: 'sfx-laser', name: 'Lazer', category: 'fx', bytes: () => make(0.35, (t) => {
        const e = env(t, 0.01, 0.05, 0.4, 0.18, 0.35);
        return e * 0.4 * Math.sin(2 * Math.PI * (1400 - 900 * t) * t);
    }) },
];

function canvasPng(draw) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    draw(ctx);
    return new Promise((resolve, reject) => {
        c.toBlob(async (blob) => {
            if (!blob) return reject(new Error('sticker'));
            resolve(new Uint8Array(await blob.arrayBuffer()));
        }, 'image/png');
    });
}

const STICKERS = [
    { id: 'st-star', name: 'Yıldız', category: 'şekil', draw: (ctx) => {
        ctx.translate(128, 128); ctx.fillStyle = '#facc15';
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
            const r = i % 2 === 0 ? 96 : 40;
            i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.stroke();
    } },
    { id: 'st-arrow', name: 'Ok', category: 'şekil', draw: (ctx) => {
        ctx.translate(128, 128); ctx.rotate(-0.4);
        ctx.fillStyle = '#22d3ee'; ctx.strokeStyle = '#083344'; ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(-90, -18); ctx.lineTo(20, -18); ctx.lineTo(20, -48);
        ctx.lineTo(96, 0); ctx.lineTo(20, 48); ctx.lineTo(20, 18); ctx.lineTo(-90, 18);
        ctx.closePath(); ctx.fill(); ctx.stroke();
    } },
    { id: 'st-fire', name: 'Ateş', category: 'rozet', draw: (ctx) => {
        ctx.font = '180px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🔥', 128, 140);
    } },
    { id: 'st-gg', name: 'GG', category: 'yazı', draw: (ctx) => {
        ctx.fillStyle = '#111'; round(ctx, 18, 70, 220, 116, 24); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.font = '900 72px Impact, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GG', 128, 132);
    } },
    { id: 'st-ace', name: 'ACE', category: 'yazı', draw: (ctx) => {
        ctx.fillStyle = '#be123c'; round(ctx, 16, 72, 224, 112, 18); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; round(ctx, 16, 72, 224, 112, 18); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '900 64px Impact, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ACE', 128, 132);
    } },
    { id: 'st-like', name: 'Beğeni', category: 'rozet', draw: (ctx) => {
        ctx.font = '180px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('👍', 128, 140);
    } },
    { id: 'st-skull', name: 'Kafatası', category: 'rozet', draw: (ctx) => {
        ctx.font = '180px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('💀', 128, 140);
    } },
    { id: 'st-crown', name: 'Taç', category: 'rozet', draw: (ctx) => {
        ctx.font = '180px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('👑', 128, 140);
    } },
];

function round(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

export async function buildBuiltinPayloads() {
    const out = [];
    for (const s of SFX_PRESETS) {
        out.push({ id: s.id, kind: 'audio', name: s.name, category: s.category, ext: 'wav', bytes: s.bytes() });
    }
    for (const s of STICKERS) {
        out.push({ id: s.id, kind: 'image', name: s.name, category: s.category, ext: 'png', bytes: await canvasPng(s.draw) });
    }
    return out;
}

export const EFFECT_CARDS = [
    { id: 'fx-shake', kind: 'effect', name: 'Sarsıntı', category: 'klip', hint: 'Seçili videoya kamera sarsıntısı' },
    { id: 'fx-flash', kind: 'effect', name: 'Flash', category: 'klip', hint: 'Seçili videoya beyaz parlama' },
    { id: 'fx-look-cinematic', kind: 'effect', name: 'Sinematik', category: 'görünüm', look: 'cinematic' },
    { id: 'fx-look-vivid', kind: 'effect', name: 'Canlı', category: 'görünüm', look: 'vivid' },
    { id: 'fx-look-bw', kind: 'effect', name: 'S/B', category: 'görünüm', look: 'bw' },
    { id: 'fx-look-vintage', kind: 'effect', name: 'Vintage', category: 'görünüm', look: 'vintage' },
    { id: 'fx-anim-pop', kind: 'effect', name: 'Metin Pop', category: 'metin', anim: 'pop' },
    { id: 'fx-anim-type', kind: 'effect', name: 'Yazı makinesi', category: 'metin', anim: 'typewriter' },
    { id: 'fx-anim-bounce', kind: 'effect', name: 'Zıpla', category: 'metin', anim: 'bounce' },
    { id: 'fx-anim-glitch', kind: 'effect', name: 'Glitch yazı', category: 'metin', anim: 'glitch' },
];
