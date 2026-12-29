// WispFlow Özel Font Yöneticisi
import { fontChoices } from './textRaster.js';

export function getSavedCustomFonts() {
    try {
        const raw = localStorage.getItem('wispflow_custom_fonts');
        return raw ? JSON.parse(raw) : [];
    } catch (_) {
        return [];
    }
}

export function saveCustomFont(font) {
    try {
        const list = getSavedCustomFonts();
        if (!list.some((f) => f.v === font.v)) {
            list.push(font);
            localStorage.setItem('wispflow_custom_fonts', JSON.stringify(list));
        }
    } catch (_) {}
}

export function getAllFontChoices() {
    const custom = getSavedCustomFonts();
    const standard = [...fontChoices];
    const combined = [...standard];
    for (const c of custom) {
        if (!combined.some((x) => x.v === c.v)) {
            combined.push(c);
        }
    }
    return combined;
}

export async function loadFontFromFile(file) {
    const fontName = file.name.replace(/\.[^/.]+$/, '').trim();
    const buffer = await file.arrayBuffer();
    const font = new FontFace(fontName, buffer);
    await font.load();
    document.fonts.add(font);
    const fontVal = `"${fontName}", sans-serif`;
    saveCustomFont({ v: fontVal, l: `${fontName} (Yüklendi)` });
    return fontVal;
}

export function loadGoogleFont(fontName) {
    const clean = fontName.replace(/['"]/g, '').split(',')[0].trim();
    if (!clean) return null;
    const id = 'gf-' + clean.toLowerCase().replace(/\s+/g, '-');
    if (!document.getElementById(id)) {
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean)}:wght@400;700;900&display=swap`;
        document.head.appendChild(link);
    }
    const fontVal = `"${clean}", sans-serif`;
    saveCustomFont({ v: fontVal, l: clean });
    return fontVal;
}

// Uygulama başlarken önceden kaydedilmiş Google Fontlarını belleğe çağır
export function initSavedFonts() {
    if (typeof window === 'undefined') return;
    const saved = getSavedCustomFonts();
    for (const f of saved) {
        if (!f.l.includes('(Yüklendi)')) {
            loadGoogleFont(f.l);
        }
    }
}
