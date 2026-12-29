// src/lib/shortcuts.js
// WispFlow Özelleştirilebilir Klavye Kısayolları Motoru

export const SHORTCUT_CATEGORIES = [
    { id: 'editing', label: 'Düzenleme & Montaj' },
    { id: 'playback', label: 'Oynatma & Gezinme' },
    { id: 'view', label: 'Zaman Çizelgesi & Görünüm' },
];

export const DEFAULT_SHORTCUTS = {
    // Düzenleme & Montaj
    split:        { id: 'split',        label: 'Klibi Böl (Kes)',              category: 'editing',  default: 'S',        desc: 'İmlecin bulunduğu yerden seçili veya aktif klibi böler.' },
    delete:       { id: 'delete',       label: 'Klibi Sil',                    category: 'editing',  default: 'Delete',   desc: 'Seçili klipleri zaman çizelgesinden siler.' },
    rippleDelete: { id: 'rippleDelete', label: 'Boşluğu Kapatıp Sil (Ripple)', category: 'editing',  default: 'Shift+Delete', desc: 'Klibi silip sağdaki tüm klipleri sola kaydırır.' },
    rippleTrimLeft:  { id: 'rippleTrimLeft',  label: 'Solu Kes & Kapat (Q)',         category: 'editing',  default: 'Q',        desc: 'İmlecin solundaki kısmı kesip siler ve sağdaki tüm klipleri sola kaydırır.' },
    rippleTrimRight: { id: 'rippleTrimRight', label: 'Sağı Kes & Kapat (W)',         category: 'editing',  default: 'W',        desc: 'İmlecin sağındaki kısmı kesip siler ve sağdaki tüm klipleri sola kaydırır.' },
    duplicate:    { id: 'duplicate',    label: 'Klibi Çoğalt',                 category: 'editing',  default: 'Ctrl+D',   desc: 'Seçili klibin hemen yanına bir kopyasını oluşturur.' },
    merge:        { id: 'merge',        label: 'Klipleri Birleştir',           category: 'editing',  default: 'Ctrl+M',   desc: 'Ardışık seçili video kliplerini tek parça yapar.' },
    undo:         { id: 'undo',         label: 'Geri Al',                      category: 'editing',  default: 'Ctrl+Z',   desc: 'Son işlemi geri alır.' },
    redo:         { id: 'redo',         label: 'İleri Al',                     category: 'editing',  default: 'Ctrl+Y',   desc: 'Geri alınan işlemi yeniden uygular.' },
    selectAll:    { id: 'selectAll',    label: 'Tüm Klipleri Seç',             category: 'editing',  default: 'Ctrl+A',   desc: 'Zaman çizelgesindeki tüm klipleri seçer.' },
    save:         { id: 'save',         label: 'Projeyi Kaydet',               category: 'editing',  default: 'Ctrl+S',   desc: 'Mevcut projeyi diske kaydeder.' },
    open:         { id: 'open',         label: 'Proje Aç',                     category: 'editing',  default: 'Ctrl+O',   desc: 'Kaydedilmiş bir .wispflow projesi açar.' },

    // Oynatma & Gezinme
    playToggle:   { id: 'playToggle',   label: 'Oynat / Durdur',               category: 'playback', default: 'Space',    desc: 'Önizlemeyi başlatır veya durdurur.' },
    stepBack:     { id: 'stepBack',     label: '1 Kare Geri',                  category: 'playback', default: 'ArrowLeft', desc: 'İmleci 1 kare geriye kaydırır.' },
    stepForward:  { id: 'stepForward',  label: '1 Kare İleri',                 category: 'playback', default: 'ArrowRight', desc: 'İmleci 1 kare ileriye kaydırır.' },
    jumpBack:     { id: 'jumpBack',     label: '1 Saniye Geri',                category: 'playback', default: 'Shift+ArrowLeft', desc: 'İmleci 1 saniye geriye sıçratır.' },
    jumpForward:  { id: 'jumpForward',  label: '1 Saniye İleri',               category: 'playback', default: 'Shift+ArrowRight', desc: 'İmleci 1 saniye ileriye sıçratır.' },
    seekStart:    { id: 'seekStart',    label: 'Başa Git (00:00)',             category: 'playback', default: 'Home',       desc: 'İmleci zaman çizelgesinin en başına alır.' },
    seekEnd:      { id: 'seekEnd',      label: 'Sona Git',                     category: 'playback', default: 'End',        desc: 'İmleci projenin sonuna alır.' },

    // Görünüm & Zaman Çizelgesi
    zoomIn:       { id: 'zoomIn',       label: 'Zaman Çizelgesi Yakınlaş (+)', category: 'view',     default: '+',        desc: 'Zaman çizelgesini yatayda genişletir.' },
    zoomOut:      { id: 'zoomOut',      label: 'Zaman Çizelgesi Uzaklaş (-)',  category: 'view',     default: '-',        desc: 'Zaman çizelgesini yatayda küçültür.' },
    escape:       { id: 'escape',       label: 'Seçimi Temizle',               category: 'view',     default: 'Escape',   desc: 'Tüm seçili kliplerin seçimini kaldırır.' },
    toggleFullscreen: { id: 'toggleFullscreen', label: 'Tam Ekran Önizleme (Sinema)', category: 'view', default: 'F', desc: 'Önizleme monitörünü tam ekran sinema moduna alır veya kapatır.' },
};

export const SHORTCUT_PRESETS = {
    wispflow: {
        name: 'WispFlow Standart (Varsayılan)',
        shortcuts: Object.fromEntries(Object.entries(DEFAULT_SHORTCUTS).map(([k, v]) => [k, v.default])),
    },
    premiere: {
        name: 'Adobe Premiere Pro Stili',
        shortcuts: {
            ...Object.fromEntries(Object.entries(DEFAULT_SHORTCUTS).map(([k, v]) => [k, v.default])),
            split: 'C',
            duplicate: 'Ctrl+D',
            rippleDelete: 'Shift+Delete',
            undo: 'Ctrl+Z',
            redo: 'Ctrl+Shift+Z',
        },
    },
    capcut: {
        name: 'CapCut Stili',
        shortcuts: {
            ...Object.fromEntries(Object.entries(DEFAULT_SHORTCUTS).map(([k, v]) => [k, v.default])),
            split: 'Ctrl+B',
            delete: 'Delete',
            duplicate: 'Ctrl+D',
        },
    },
    davinci: {
        name: 'DaVinci Resolve Stili',
        shortcuts: {
            ...Object.fromEntries(Object.entries(DEFAULT_SHORTCUTS).map(([k, v]) => [k, v.default])),
            split: 'Ctrl+\\',
            delete: 'Backspace',
            rippleDelete: 'Shift+Backspace',
        },
    },
};

const STORAGE_KEY = 'wispflow_custom_shortcuts_v1';

export function loadShortcuts() {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return { ...SHORTCUT_PRESETS.wispflow.shortcuts, ...parsed };
            }
        }
    } catch (_) {}
    return { ...SHORTCUT_PRESETS.wispflow.shortcuts };
}

export function saveShortcuts(map) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
        }
    } catch (_) {}
}

export function resetShortcuts() {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(STORAGE_KEY);
        }
    } catch (_) {}
    return { ...SHORTCUT_PRESETS.wispflow.shortcuts };
}

/**
 * Klavyeden basılan tuş olayını okunabilir bir kısayol dizgisine (örn: "Ctrl+Z", "Space", "Shift+Delete") çevirir.
 */
export function eventToKeyCombo(e) {
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let key = e.key;

    // Özel tuşları güzelleştir
    if (e.code === 'Space') key = 'Space';
    else if (key === ' ') key = 'Space';
    else if (key === 'Escape') key = 'Escape';
    else if (key === 'Delete') key = 'Delete';
    else if (key === 'Backspace') key = 'Backspace';
    else if (key === 'ArrowLeft') key = 'ArrowLeft';
    else if (key === 'ArrowRight') key = 'ArrowRight';
    else if (key === 'ArrowUp') key = 'ArrowUp';
    else if (key === 'ArrowDown') key = 'ArrowDown';
    else if (key === 'Home') key = 'Home';
    else if (key === 'End') key = 'End';
    else if (key === 'Enter') key = 'Enter';
    else if (key === 'Tab') key = 'Tab';
    else if (key === '+' || key === '=') key = '+';
    else if (key === '-' || key === '_') key = '-';
    else if (key.length === 1) {
        key = key.toUpperCase();
    }

    // Yalnızca niteleyici tuşa basıldıysa (tek başına Ctrl/Shift/Alt) henüz tam kombinasyon değildir
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return null;
    }

    if (!parts.includes(key)) {
        parts.push(key);
    }

    return parts.join('+');
}

/**
 * Bir klavye olayının (e) verilen kısayol dizgisiyle eşleşip eşleşmediğini kontrol eder.
 */
export function matchesShortcut(e, shortcutStr) {
    if (!shortcutStr) return false;
    if (typeof shortcutStr === 'object' && shortcutStr.default) {
        shortcutStr = shortcutStr.default;
    }
    if (typeof shortcutStr !== 'string') return false;

    const parts = shortcutStr.split('+');
    const hasCtrl = parts.includes('Ctrl');
    const hasAlt = parts.includes('Alt');
    const hasShift = parts.includes('Shift');
    const keyPart = parts.find((p) => !['Ctrl', 'Alt', 'Shift'].includes(p)) || '';

    // Niteleyici kontrolleri
    const eventCtrl = !!(e.ctrlKey || e.metaKey);
    const eventAlt = !!e.altKey;
    const eventShift = !!e.shiftKey;

    if (hasCtrl !== eventCtrl) return false;
    if (hasAlt !== eventAlt) return false;
    if (hasShift !== eventShift) return false;

    // Tuş kontrolleri
    if (keyPart === 'Space') {
        return e.code === 'Space' || e.key === ' ';
    }
    if (keyPart === '+') {
        return e.key === '+' || e.key === '=' || e.code === 'NumpadAdd';
    }
    if (keyPart === '-') {
        return e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract';
    }
    if (keyPart.length === 1) {
        return e.key.toUpperCase() === keyPart.toUpperCase();
    }
    return e.key === keyPart || e.code === keyPart;
}
