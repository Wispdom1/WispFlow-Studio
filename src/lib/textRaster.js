import { hexToRgba } from './util.js';
import { typewriterText } from './motion.js';
import { buildCanvasFilter } from './looks.js';

let _sharedChromaCanvas = null;

function applyChromaAndDraw(ctx, img, dx, dy, dw, dh, item) {
    const pw = Math.max(2, Math.min(1920, Math.round(dw)));
    const ph = Math.max(2, Math.min(1920, Math.round(dh)));
    if (!_sharedChromaCanvas) {
        _sharedChromaCanvas = document.createElement('canvas');
    }
    if (_sharedChromaCanvas.width !== pw || _sharedChromaCanvas.height !== ph) {
        _sharedChromaCanvas.width = pw;
        _sharedChromaCanvas.height = ph;
    }
    const cctx = _sharedChromaCanvas.getContext('2d', { willReadFrequently: true });
    cctx.clearRect(0, 0, pw, ph);
    cctx.drawImage(img, 0, 0, pw, ph);

    try {
        const imgData = cctx.getImageData(0, 0, pw, ph);
        const d = imgData.data;
        const sim = Math.max(0.05, Math.min(0.8, item.chromaSim ?? 0.28));
        const thresh = sim * 440;
        const smooth = Math.max(0.05, item.chromaSmooth ?? 0.10);
        const edge = thresh * smooth * 2.5;

        const targets = [];
        const colorList = Array.isArray(item.chromaColors) && item.chromaColors.length > 0
            ? item.chromaColors
            : (item.chromaColor ? [item.chromaColor] : ['#00ff00']);

        for (const c of colorList) {
            if (typeof c === 'string' && c.startsWith('#')) {
                const hex = c.slice(1);
                if (hex.length === 6) {
                    targets.push({
                        r: parseInt(hex.slice(0, 2), 16) || 0,
                        g: parseInt(hex.slice(2, 4), 16) || 0,
                        b: parseInt(hex.slice(4, 6), 16) || 0,
                    });
                }
            }
        }
        if (!targets.length) targets.push({ r: 0, g: 255, b: 0 });

        for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            let minDist = Infinity;
            for (let j = 0; j < targets.length; j++) {
                const tg = targets[j];
                const dr = r - tg.r, dg = g - tg.g, db = b - tg.b;
                const dist = Math.sqrt(dr * dr + dg * dg + db * db);
                if (dist < minDist) minDist = dist;
            }
            if (minDist < thresh) {
                if (minDist < thresh - edge) {
                    d[i + 3] = 0;
                } else {
                    d[i + 3] = Math.round(((minDist - (thresh - edge)) / Math.max(1, edge)) * d[i + 3]);
                }
            }
        }
        cctx.putImageData(imgData, 0, 0);
        ctx.drawImage(_sharedChromaCanvas, dx, dy, dw, dh);
    } catch (_) {
        ctx.drawImage(img, dx, dy, dw, dh);
    }
}

let _measure = null;
const measureCtx = () => {
    if (!_measure) _measure = document.createElement('canvas').getContext('2d');
    return _measure;
};

const fontOf = (t, scale) =>
    `${t.italic ? 'italic ' : ''}${t.bold ? '900' : '400'} ${Math.max(6, t.fontSize * scale)}px ${t.fontFamily}`;

export function measureText(t, scale, ctx = measureCtx()) {
    ctx.save();
    ctx.font = fontOf(t, scale);
    ctx.letterSpacing = `${(t.letterSpacing || 0) * scale}px`;
    const lines = String(t.text || ' ').split('\n');
    const fs = Math.max(6, t.fontSize * scale);
    const lh = fs * 1.18;
    let w = 0;
    for (const l of lines) w = Math.max(w, ctx.measureText(l || ' ').width);
    ctx.restore();
    const pad = t.hasBg ? (t.bgPadding || 0) * scale : 0;
    return { w: w + pad * 2, h: lines.length * lh + pad * 2, lines, lh, fs, pad, textW: w };
}

function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

export function drawText(ctx, t, cx, cy, scale, alpha = 1, mot = null) {
    const vis = mot ? { ...t, text: typewriterText(t, mot.chars) } : t;
    const m = measureText(vis, scale, ctx);
    ctx.save();
    ctx.translate(cx, cy);
    if (mot?.scale && mot.scale !== 1) ctx.scale(mot.scale, mot.scale);
    const rot = (t.rotation || 0) + (mot?.rot || 0);
    if (rot) ctx.rotate((rot * Math.PI) / 180);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * ((t.opacity ?? 100) / 100)));
    ctx.font = fontOf(t, scale);
    ctx.letterSpacing = `${(t.letterSpacing || 0) * scale}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    if (t.hasBg) {
        ctx.fillStyle = hexToRgba(t.bgColor, t.bgOpacity);
        roundRect(ctx, -m.w / 2, -m.h / 2, m.w, m.h, (t.bgRadius || 0) * scale);
        ctx.fill();
    }

    const top = -(m.lines.length * m.lh) / 2 + m.lh / 2;
    m.lines.forEach((line, i) => {
        const y = top + i * m.lh;
        if (t.shadowBlur > 0) {
            ctx.shadowColor = t.shadowColor;
            ctx.shadowBlur = t.shadowBlur * scale;
            ctx.shadowOffsetY = 3 * scale;
        }
        if (t.strokeWidth > 0) {
            ctx.lineWidth = t.strokeWidth * scale * 2;
            ctx.strokeStyle = t.strokeColor;
            ctx.strokeText(line, 0, y);
            ctx.shadowColor = 'transparent';
        }
        ctx.fillStyle = t.color;
        ctx.fillText(line, 0, y);
        ctx.shadowColor = 'transparent';
    });
    ctx.restore();
}

export function imageBox(item, img, outW) {
    const w = Math.max(4, item.width * outW);
    const h = w * ((img?.naturalHeight || 1) / (img?.naturalWidth || 1));
    return { w, h };
}

export function drawImageItem(ctx, item, img, cx, cy, outW, alpha = 1, mot = null) {
    if (!img || !img.complete || !img.naturalWidth) return;
    const { w, h } = imageBox(item, img, outW);
    ctx.save();
    ctx.translate(cx, cy);
    if (mot?.scale && mot.scale !== 1) ctx.scale(mot.scale, mot.scale);
    const rot = (item.rotation || 0) + (mot?.rot || 0);
    if (rot) ctx.rotate((rot * Math.PI) / 180);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * ((item.opacity ?? 100) / 100)));
    ctx.imageSmoothingQuality = 'high';
    const flt = buildCanvasFilter(item);
    if (flt && flt !== 'none') {
        ctx.filter = flt;
    }
    if (item.chromaKey) {
        applyChromaAndDraw(ctx, img, -w / 2, -h / 2, w, h, item);
    } else {
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
    }
    ctx.restore();
}

const canvasToPng = (canvas) =>
    new Promise((resolve, reject) => {
        canvas.toBlob(async (blob) => {
            if (!blob) return reject(new Error('PNG üretilemedi'));
            resolve(new Uint8Array(await blob.arrayBuffer()));
        }, 'image/png');
    });

function rotatedBounds(w, h, deg) {
    const r = ((deg || 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    return { w: w * c + h * s, h: w * s + h * c };
}

export async function rasterizeText(t, outW, outH, scale) {
    const m = measureText(t, scale);
    const glow = Math.ceil((t.strokeWidth || 0) * scale + (t.shadowBlur || 0) * scale * 1.6 + 8 * scale);
    const b = rotatedBounds(m.w + glow * 2, m.h + glow * 2, t.rotation);
    const W = Math.max(8, Math.ceil(b.w)), H = Math.max(8, Math.ceil(b.h));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    drawText(ctx, t, W / 2, H / 2, scale, 1);
    return { png: await canvasToPng(canvas), x: Math.round(t.x * outW - W / 2), y: Math.round(t.y * outH - H / 2), w: W, h: H };
}

export async function rasterizeImage(item, img, outW, outH) {
    const { w, h } = imageBox(item, img, outW);
    const b = rotatedBounds(w, h, item.rotation);
    const W = Math.max(4, Math.ceil(b.w)), H = Math.max(4, Math.ceil(b.h));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    drawImageItem(canvas.getContext('2d'), item, img, W / 2, H / 2, outW, 1);
    return { png: await canvasToPng(canvas), x: Math.round(item.x * outW - W / 2), y: Math.round(item.y * outH - H / 2), w: W, h: H };
}

export const fontChoices = [
    { v: 'Impact, sans-serif', l: 'Impact' },
    { v: "'Arial Black', sans-serif", l: 'Arial Black' },
    { v: "'Segoe UI', sans-serif", l: 'Segoe UI' },
    { v: "'Trebuchet MS', sans-serif", l: 'Trebuchet' },
    { v: "'Courier New', monospace", l: 'Courier New' },
    { v: 'Georgia, serif', l: 'Georgia' },
    { v: "'Bebas Neue', sans-serif", l: 'Bebas Neue' },
    { v: "'Oswald', sans-serif", l: 'Oswald' },
    { v: "'Pacifico', cursive", l: 'Pacifico' }
];