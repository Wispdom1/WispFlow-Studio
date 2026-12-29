// src/components/SettingsModal.jsx
import React, { useState, useEffect, useRef } from 'react';
import {
    Keyboard, X, RotateCcw, Search, Check, AlertTriangle, Sparkles, Sliders, Command
} from 'lucide-react';
import {
    DEFAULT_SHORTCUTS, SHORTCUT_CATEGORIES, SHORTCUT_PRESETS,
    saveShortcuts, resetShortcuts, eventToKeyCombo
} from '../lib/shortcuts.js';

export default function SettingsModal({ open, onClose, shortcuts, onSaveShortcuts, toast = () => {} }) {
    const [search, setSearch] = useState('');
    const [recordingId, setRecordingId] = useState(null);
    const [activeTab, setActiveTab] = useState('shortcuts'); // 'shortcuts' | 'general'
    const [presetName, setPresetName] = useState('wispflow');
    const modalRef = useRef(null);

    // Klavye dinleme modu (Tuş atama)
    useEffect(() => {
        if (!open || !recordingId) return;

        const handleKeyDown = (e) => {
            e.preventDefault();
            e.stopPropagation();

            // Escape ile kaydı iptal et
            if (e.key === 'Escape' && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                setRecordingId(null);
                return;
            }

            const combo = eventToKeyCombo(e);
            if (!combo) return; // Sadece Ctrl/Shift gibi niteleyiciye basıldıysa bekle

            // Yeni kısayolu ata
            const next = { ...shortcuts, [recordingId]: combo };
            onSaveShortcuts(next);
            saveShortcuts(next);
            toast(`Kısayol güncellendi: [${combo}]`, 'ok');
            setRecordingId(null);
        };

        window.addEventListener('keydown', handleKeyDown, { capture: true });
        return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
    }, [open, recordingId, shortcuts, onSaveShortcuts, toast]);

    if (!open) return null;

    // Hazır profil uygula (WispFlow, Premiere, CapCut, DaVinci)
    const applyPreset = (key) => {
        const p = SHORTCUT_PRESETS[key];
        if (!p) return;
        setPresetName(key);
        onSaveShortcuts(p.shortcuts);
        saveShortcuts(p.shortcuts);
        toast(`${p.name} profili uygulandı!`, 'ok');
    };

    // Tümünü varsayılana sıfırla
    const handleResetAll = () => {
        const def = resetShortcuts();
        setPresetName('wispflow');
        onSaveShortcuts(def);
        toast('Tüm kısayollar varsayılana sıfırlandı.', 'ok');
    };

    // Tek bir kısayolu varsayılanına sıfırla
    const handleResetSingle = (id) => {
        const defVal = DEFAULT_SHORTCUTS[id]?.default;
        if (!defVal) return;
        const next = { ...shortcuts, [id]: defVal };
        onSaveShortcuts(next);
        saveShortcuts(next);
    };

    // Arama filtreleme
    const filteredList = Object.values(DEFAULT_SHORTCUTS).filter((item) => {
        const query = search.toLowerCase().trim();
        if (!query) return true;
        const currentKey = (shortcuts[item.id] || item.default).toLowerCase();
        return (
            item.label.toLowerCase().includes(query) ||
            item.desc.toLowerCase().includes(query) ||
            currentKey.includes(query)
        );
    });

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 select-none animate-in fade-in duration-150">
            <div
                ref={modalRef}
                className="bg-[#0d0e13] border border-[#20222d] rounded-2xl w-full max-w-2xl max-h-[88vh] shadow-2xl flex flex-col overflow-hidden text-slate-200"
            >
                {/* ÜST BAŞLIK */}
                <div className="h-14 px-5 border-b border-[#1b1c23] flex items-center justify-between shrink-0 bg-[#101117]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#181926] border border-[#27293d] flex items-center justify-center text-slate-200">
                            <Keyboard size={16} />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white">Ayarlar & Klavye Kısayolları</h2>
                            <p className="text-[10px] text-slate-400">Tüm kurgu tuşlarını dilediğiniz gibi özelleştirin.</p>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="w-7 h-7 rounded-lg hover:bg-[#1c1d27] text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                        title="Kapat (Esc)"
                    >
                        <X size={15} />
                    </button>
                </div>

                {/* HAZIR PROFİLLER & ARAMA ÇUBUĞU */}
                <div className="p-4 border-b border-[#1b1c23] flex flex-col gap-3 bg-[#0a0b0f] shrink-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        {/* Preset Butonları */}
                        <div className="flex items-center gap-1.5 bg-[#121319] p-1 rounded-lg border border-[#1f212a]">
                            <span className="text-[10px] text-slate-400 px-2 font-semibold">Hazır Profil:</span>
                            {Object.entries(SHORTCUT_PRESETS).map(([key, p]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => applyPreset(key)}
                                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition cursor-pointer ${
                                        presetName === key
                                            ? 'bg-[#222432] text-white border border-[#373a4e] shadow-sm'
                                            : 'text-slate-400 hover:text-white border border-transparent'
                                    }`}
                                >
                                    {key === 'wispflow' ? 'WispFlow' : key === 'premiere' ? 'Premiere' : key === 'capcut' ? 'CapCut' : 'DaVinci'}
                                </button>
                            ))}
                        </div>

                        {/* Sıfırla Butonu */}
                        <button
                            type="button"
                            onClick={handleResetAll}
                            className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-white bg-[#14151c] hover:bg-[#1d1e28] border border-[#222430] px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                            title="Tüm kısayolları fabrika ayarlarına döndür"
                        >
                            <RotateCcw size={11} />
                            <span>Varsayılana Sıfırla</span>
                        </button>
                    </div>

                    {/* Arama Kutusu */}
                    <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Kısayol veya komut ara (örn: Kes, Oynat, Sil, Ctrl+D)..."
                            className="w-full bg-[#121319] border border-[#1e2028] focus:border-slate-400 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        {search && (
                            <button
                                onClick={() => setSearch('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs"
                            >
                                Temizle
                            </button>
                        )}
                    </div>
                </div>

                {/* KISAYOL LİSTESİ */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5 custom-scrollbar">
                    {SHORTCUT_CATEGORIES.map((cat) => {
                        const items = filteredList.filter((x) => x.category === cat.id);
                        if (!items.length) return null;

                        return (
                            <div key={cat.id} className="flex flex-col gap-2">
                                <div className="flex items-center gap-2 px-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{cat.label}</span>
                                    <div className="h-px bg-[#1d1f2a] flex-1" />
                                    <span className="text-[10px] text-slate-500 font-mono">({items.length})</span>
                                </div>

                                <div className="bg-[#101117] border border-[#1d1f2a] rounded-xl overflow-hidden divide-y divide-[#181a24]">
                                    {items.map((item) => {
                                        const currentVal = shortcuts[item.id] || item.default;
                                        const isRecording = recordingId === item.id;
                                        const isModified = currentVal !== item.default;

                                        return (
                                            <div
                                                key={item.id}
                                                className={`p-3 flex items-center justify-between gap-3 transition-colors ${
                                                    isRecording ? 'bg-[#181528]' : 'hover:bg-[#13141c]'
                                                }`}
                                            >
                                                {/* Sol: Komut Adı ve Açıklama */}
                                                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold text-white truncate">{item.label}</span>
                                                        {isModified && (
                                                            <span className="text-[9px] font-mono text-amber-300 bg-amber-950/40 border border-amber-500/30 px-1.5 py-0.2 rounded">
                                                                Değiştirildi
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-[10px] text-slate-400 truncate leading-relaxed">{item.desc}</span>
                                                </div>

                                                {/* Sağ: Tuş Değiştirme Butonu */}
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {isModified && !isRecording && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleResetSingle(item.id)}
                                                            title={`Varsayılana dön (${item.default})`}
                                                            className="text-slate-500 hover:text-slate-300 p-1 rounded transition cursor-pointer"
                                                        >
                                                            <RotateCcw size={11} />
                                                        </button>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() => setRecordingId(isRecording ? null : item.id)}
                                                        className={`min-w-[76px] px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center justify-center transition cursor-pointer shadow-sm ${
                                                            isRecording
                                                                ? 'bg-[#7c3aed] text-white border-[#a78bfa] animate-pulse ring-2 ring-[#7c3aed]/40'
                                                                : 'bg-[#151620] hover:bg-[#1e202c] text-slate-200 border-[#27293a] hover:border-[#383b52]'
                                                        }`}
                                                    >
                                                        {isRecording ? 'Tuşa Basın...' : currentVal}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}

                    {filteredList.length === 0 && (
                        <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                            <Search size={24} className="opacity-40" />
                            <span>Aradığınız kriterlere uygun kısayol bulunamadı.</span>
                        </div>
                    )}
                </div>

                {/* BİLGİLENDİRME & KAPATMA ALTI */}
                <div className="p-3.5 px-5 border-t border-[#1b1c23] bg-[#101117] flex items-center justify-between text-xs">
                    <span className="text-[11px] text-slate-400">
                        {recordingId ? 'Yeni tuşa basın (İptal etmek için Esc)' : 'Değiştirmek istediğiniz kısayol kutucuğuna tıklayıp yeni tuşa basmanız yeterlidir.'}
                    </span>

                    <button
                        type="button"
                        onClick={onClose}
                        className="bg-white hover:bg-slate-200 active:scale-[0.98] text-black font-extrabold px-5 py-1.5 rounded-lg text-xs transition cursor-pointer shadow-sm"
                    >
                        Tamam
                    </button>
                </div>
            </div>
        </div>
    );
}
