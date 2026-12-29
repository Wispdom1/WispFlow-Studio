/** Metin / görsel giriş animasyonları — önizleme ve export aynı eğrileri kullanır. */

export const TEXT_ANIMS = [
    { id: 'none', name: 'Yok' },
    { id: 'fade', name: 'Belirme' },
    { id: 'pop', name: 'Pop' },
    { id: 'zoomin', name: 'Yakınlaş (Küçük→Büyük)' },
    { id: 'zoom', name: 'Uzaklaş (Büyük→Küçük)' },
    { id: 'slideUp', name: 'Aşağıdan' },
    { id: 'slideDown', name: 'Yukarıdan' },
    { id: 'slideLeft', name: 'Soldan' },
    { id: 'slideRight', name: 'Sağdan' },
    { id: 'bounce', name: 'Zıpla' },
    { id: 'shake', name: 'Sarsıl' },
    { id: 'spin', name: 'Dön' },
    { id: 'typewriter', name: 'Yazı makinesi' },
    { id: 'glitch', name: 'Glitch' },
];

export const IMAGE_ANIMS = TEXT_ANIMS.filter((a) => a.id !== 'typewriter');

const easeOutBack = (x) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
};
const easeOut = (x) => 1 - (1 - x) ** 3;

export function animDurOf(item) {
    return Math.max(0.08, Math.min(item.duration * 0.85, item.animDur ?? 0.45));
}

/**
 * tAbs: zaman çizelgesi saniyesi
 * @returns {{ alpha: number, scale: number, dx: number, dy: number, rot: number, chars: number }}
 */
export function motionOf(item, tAbs, fadeA = 1) {
    const local = tAbs - item.timelineStart;
    const id = item.anim || 'none';
    const d = animDurOf(item);
    const u = Math.min(1, Math.max(0, local / d));
    const out = { alpha: fadeA, scale: 1, dx: 0, dy: 0, rot: 0, chars: Infinity };

    switch (id) {
        case 'none':
            break;
        case 'fade':
            out.alpha *= u;
            break;
        case 'pop':
            out.scale = 0.15 + 0.85 * easeOutBack(u);
            out.alpha *= Math.min(1, u * 4);
            break;
        case 'zoomin':
            out.scale = 0.2 + 0.8 * easeOut(u);
            out.alpha *= Math.min(1, u * 3);
            break;
        case 'zoom':
            out.scale = 1.45 - 0.45 * easeOut(u);
            out.alpha *= u;
            break;
        case 'slideUp':
            out.dy = (1 - easeOut(u)) * 90;
            out.alpha *= u;
            break;
        case 'slideDown':
            out.dy = (easeOut(u) - 1) * 90;
            out.alpha *= u;
            break;
        case 'slideLeft':
            out.dx = (1 - easeOut(u)) * 110;
            out.alpha *= u;
            break;
        case 'slideRight':
            out.dx = (easeOut(u) - 1) * 110;
            out.alpha *= u;
            break;
        case 'bounce':
            out.dy = Math.sin(u * Math.PI) * -48 * (1 - u * 0.35);
            out.scale = 1 + Math.sin(u * Math.PI) * 0.12;
            out.alpha *= Math.min(1, u * 3);
            break;
        case 'shake': {
            const w = 1 - u;
            out.dx = Math.sin(local * 62) * 11 * w;
            out.dy = Math.cos(local * 51) * 8 * w;
            break;
        }
        case 'spin':
            out.rot = (1 - easeOut(u)) * 360;
            out.scale = 0.45 + 0.55 * u;
            out.alpha *= u;
            break;
        case 'typewriter': {
            const n = String(item.text || '').length;
            out.chars = Math.min(n, Math.floor(u * (n + 1)));
            break;
        }
        case 'glitch': {
            const w = 1 - u;
            out.dx = Math.sin(local * 88) * 14 * w;
            out.dy = Math.cos(local * 121) * 6 * w;
            out.alpha *= 0.7 + 0.3 * Math.abs(Math.sin(local * 40));
            break;
        }
        default:
            break;
    }
    return out;
}

export function typewriterText(item, chars) {
    if (!Number.isFinite(chars) || chars === Infinity) return item.text;
    return String(item.text || '').slice(0, Math.max(0, chars));
}
