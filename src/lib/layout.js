import { clamp } from './util.js';
import { REF_W, ASPECT_RATIOS, normalizeFormat } from './project.js';

export const evenInt = (n) => Math.max(2, Math.round(n / 2) * 2);

export const PREVIEW_OUT = { vertical: [1080, 1920], horizontal: [1920, 1080] };
for (const [fKey, data] of Object.entries(ASPECT_RATIOS)) {
    PREVIEW_OUT[fKey] = (data.sizes && data.sizes['1080p']) || data.preview;
}

/** Hedefi kaplayacak şekilde kaynaktan kırpılacak normalize dikdörtgen */
export function coverRect(srcAspect, dstW, dstH, fx = 0.5, fy = 0.5) {
    const dstA = dstW / dstH;
    if (srcAspect > dstA) {
        const w = dstA / srcAspect;
        return { x: (1 - w) * clamp(fx, 0, 1), y: 0, w, h: 1 };
    }
    const h = srcAspect / dstA;
    return { x: 0, y: (1 - h) * clamp(fy, 0, 1), w: 1, h };
}

/** Kutuya sığdırılmış boyut (letterbox) */
export function fitSize(srcAspect, boxW, boxH) {
    let w = boxW, h = w / srcAspect;
    if (h > boxH) { h = boxH; w = h * srcAspect; }
    return { w: evenInt(w), h: evenInt(h) };
}

/** Kamera kutusu */
export function camGeometry(camBox, srcAspect, camAspect) {
    let w = clamp(camBox.w, 0.06, 1);
    let h = (w * srcAspect) / camAspect;
    if (h > 1) { h = 1; w = (camAspect * h) / srcAspect; }
    return { x: clamp(camBox.x, 0, 1 - w), y: clamp(camBox.y, 0, 1 - h), w, h };
}

export const camRegionHeight = (outH, ratio) => evenInt(outH * ratio);

export function buildBaseOps({ outW, outH, srcW, srcH, settings }) {
    const srcA = srcW / srcH;
    const vertical = outH > outW;
    const outA = outW / outH;
    const ops = [];

    // MOD 1: Yüz Kamerası + Oyun Modu (İki parçalı yayıncı modu)
    if (vertical && settings.layoutMode === 'kamera-oyun') {
        const camH = camRegionHeight(outH, settings.camRatio || 0.34);
        const gameH = outH - camH;
        const cam = camGeometry(settings.camBox || { x: 0.04, y: 0.06, w: 0.26 }, srcA, outW / camH);
        ops.push({ kind: 'blit', role: 'cam', src: cam, dst: { x: 0, y: 0, w: outW, h: camH } });
        if (settings.gameFit === 'cover') {
            ops.push({ kind: 'blit', role: 'game', src: coverRect(srcA, outW, gameH, settings.gameFocus ?? 0.5, 0.5), dst: { x: 0, y: camH, w: outW, h: gameH } });
        } else {
            const sigma = Math.max(0, settings.blur || 25) * 0.6 * (outW / REF_W.vertical);
            const fit = fitSize(srcA, outW, gameH);
            ops.push({ kind: 'bg', src: coverRect(srcA, outW, gameH, 0.5, 0.5), dst: { x: 0, y: camH, w: outW, h: gameH }, sigma, dim: settings.bgDim || 0.35 });
            ops.push({ kind: 'blit', role: 'game', src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x: Math.round((outW - fit.w) / 2), y: camH + Math.round((gameH - fit.h) / 2), w: fit.w, h: fit.h } });
        }
        return ops;
    }

    // MOD 2: Sinematik Bulanık Arka Plan Modu (16:9 videoyu 9:16'da arkası bulanık gösterme)
    if (vertical && settings.layoutMode === 'sadece-oyun') {
        const sigma = Math.max(0, settings.blur || 25) * 0.6 * (outW / REF_W.vertical);
        const gameH = evenInt(outH * 0.65);
        const fit = fitSize(srcA, outW, gameH);
        ops.push({ kind: 'bg', src: coverRect(srcA, outW, outH, settings.gameFocus ?? 0.5, 0.5), dst: { x: 0, y: 0, w: outW, h: outH }, sigma, dim: settings.bgDim || 0.35 });
        ops.push({ kind: 'blit', role: 'game', src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x: Math.round((outW - fit.w) / 2), y: Math.round((outH - fit.h) / 2), w: fit.w, h: fit.h } });
        return ops;
    }

    // MOD 3: STANDART CAPCUT / SERBEST MOD (VARSAYILAN - KAMERA KAPALI, DOĞAL BOYUTLANDIRMA)
    // 9:16 video ise tam ekran (cover/tam dolu), 16:9 ise doğal fit veya cover
    if (Math.abs(srcA - outA) / outA < 0.08) {
        // Zaten aynı oran (örn: 9:16 video 9:16 çıktıya gelmiş) -> TAM EKRAN DOLDUR, SIFIR BOŞLUK
        ops.push({ kind: 'blit', role: 'game', src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x: 0, y: 0, w: outW, h: outH } });
    } else if (settings.gameFit === 'cover') {
        // Kullanıcı doldur seçmişse kırparak tam ekran
        ops.push({ kind: 'blit', role: 'game', src: coverRect(srcA, outW, outH, settings.gameFocus ?? 0.5, 0.5), dst: { x: 0, y: 0, w: outW, h: outH } });
    } else {
        // Sığdır (Fit): CapCut gibi doğal oranında ortala
        const fit = fitSize(srcA, outW, outH);
        // Eğer kullanıcı blur istemişse arka plan bulanık
        if ((settings.blur || 0) > 0) {
            const sigma = Math.max(0, settings.blur) * 0.6 * (outW / REF_W.vertical);
            ops.push({ kind: 'bg', src: coverRect(srcA, outW, outH, 0.5, 0.5), dst: { x: 0, y: 0, w: outW, h: outH }, sigma, dim: settings.bgDim || 0.35 });
        }
        ops.push({ kind: 'blit', role: 'game', src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x: Math.round((outW - fit.w) / 2), y: Math.round((outH - fit.h) / 2), w: fit.w, h: fit.h } });
    }

    return ops;
}

export function pipGeometry(item, outW, outH, srcW, srcH) {
    const sb = item.srcBox;
    const aspect = (sb.w * srcW) / Math.max(1e-6, sb.h * srcH);
    let W = clamp(item.outBox.w, 0.08, 1) * outW;
    let H = W / aspect;
    if (H > outH) { H = outH; W = H * aspect; }
    return {
        src: sb,
        dst: { x: clamp(item.outBox.x * outW, 0, outW - W), y: clamp(item.outBox.y * outH, 0, outH - H), w: W, h: H },
    };
}

export const overlayScale = (outW, format) => {
    const norm = normalizeFormat(format);
    const ref = REF_W[norm] || 1080;
    return outW / ref;
};
