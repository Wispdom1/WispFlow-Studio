// src/components/SilenceCutModal.jsx
import React, { useState, useMemo } from 'react';
import { X, Scissors, Volume2, Sparkles, Check, AlertCircle, Clock, Zap } from 'lucide-react';
import { detectSilenceIntervals, applyJumpCut } from '../lib/silence.js';
import { fmtTime } from '../lib/util.js';

export default function SilenceCutModal({ open, onClose, selectedItem, media, project, apply, setSelected, toast = () => {} }) {
    const [threshold, setThreshold] = useState(0.04);
    const [minDuration, setMinDuration] = useState(0.45);
    const [padding, setPadding] = useState(0.08);

    const m = useMemo(() => {
        if (!selectedItem || !media) return null;
        return media.find((x) => x.id === selectedItem.mediaId);
    }, [selectedItem, media]);

    const hasAudioData = m && m.hasAudio && Array.isArray(m.peaks) && m.peaks.length > 0;

    // Canlı sessizlik analizi
    const silentIntervals = useMemo(() => {
        if (!open || !hasAudioData || !selectedItem) return [];
        return detectSilenceIntervals(m.peaks, m.barsPerSec, {
            threshold,
            minDuration,
            padding,
            srcStart: selectedItem.sourceStart || 0,
            duration: selectedItem.duration || 0,
            speed: selectedItem.speed || 1
        });
    }, [open, hasAudioData, m, selectedItem, threshold, minDuration, padding]);

    const totalSavedTime = useMemo(() => {
        return silentIntervals.reduce((sum, cur) => sum + cur.duration, 0);
    }, [silentIntervals]);

    if (!open) return null;

    const handleApply = () => {
        if (!silentIntervals.length || !selectedItem) return;

        apply((p) => {
            const res = applyJumpCut(p, selectedItem.id, silentIntervals);
            if (res.newClipIds?.length) {
                setTimeout(() => setSelected(res.newClipIds), 50);
            }
            return res.project;
        }, 'jumpcut', 900);

        toast(`${silentIntervals.length} sessiz duraksama kesildi! ${fmtTime(totalSavedTime)} süre kazanıldı.`, 'ok');
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 select-none animate-in fade-in duration-150">
            <div className="bg-[#0d0e13] border border-[#20222d] rounded-2xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden text-slate-200">
                {/* BAŞLIK */}
                <div className="h-14 px-5 border-b border-[#1b1c23] flex items-center justify-between shrink-0 bg-[#101117]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                            <Scissors size={16} />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                                Otomatik Sessizlik Kesici
                                <span className="text-[9px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.2 rounded font-mono">
                                    Jump-Cut
                                </span>
                            </h2>
                            <p className="text-[10px] text-slate-400">
                                Nefes ve sessiz duraksamaları tek tıkla kurgudan temizler.
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="w-7 h-7 rounded-lg hover:bg-[#1c1d27] text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                        <X size={15} />
                    </button>
                </div>

                <div className="p-5 flex flex-col gap-4">
                    {/* KLİP BİLGİSİ */}
                    {!selectedItem ? (
                        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>Lütfen önce zaman çizelgesinde bir video veya ses klibi seçin.</span>
                        </div>
                    ) : !hasAudioData ? (
                        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>Seçili klipte ses dalgası verisi bulunamadı veya ses kanalı kapalı.</span>
                        </div>
                    ) : (
                        <>
                            {/* KLİP ADI & SÜRE */}
                            <div className="bg-[#121319] border border-[#1e202a] p-3 rounded-xl flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                    <Volume2 size={14} className="text-[#a78bfa] shrink-0" />
                                    <span className="font-bold text-white truncate">{selectedItem.name || m?.name}</span>
                                </div>
                                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                                    Mevcut: <b className="text-slate-200">{fmtTime(selectedItem.duration)}</b>
                                </span>
                            </div>

                            {/* CANLI KAZANÇ GÖSTERGESİ */}
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="bg-[#12141d] border border-[#1d2233] p-3 rounded-xl flex flex-col gap-0.5">
                                    <span className="text-[10px] text-slate-400 font-medium">Bulunan Duraksama</span>
                                    <span className="text-lg font-extrabold text-amber-400 font-mono">
                                        {silentIntervals.length} <span className="text-xs font-normal text-slate-400">adet</span>
                                    </span>
                                </div>
                                <div className="bg-[#12141d] border border-[#1d2233] p-3 rounded-xl flex flex-col gap-0.5">
                                    <span className="text-[10px] text-slate-400 font-medium">Kurtarılan Süre</span>
                                    <span className="text-lg font-extrabold text-emerald-400 font-mono">
                                        -{fmtTime(totalSavedTime)}
                                    </span>
                                </div>
                            </div>

                            {/* GÖRSEL ŞERİT ÖNİZLEMESİ */}
                            {selectedItem.duration > 0 && (
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400 px-0.5">
                                        <span>Konuşma Akışı (Kırmızı = Kesilecek)</span>
                                        <span>Yeni Süre: <b className="text-white font-mono">{fmtTime(Math.max(0, selectedItem.duration - totalSavedTime))}</b></span>
                                    </div>
                                    <div className="h-4 w-full bg-emerald-950/70 border border-emerald-500/40 rounded-lg overflow-hidden relative">
                                        {silentIntervals.map((sil, i) => (
                                            <div
                                                key={i}
                                                style={{
                                                    left: `${(sil.start / selectedItem.duration) * 100}%`,
                                                    width: `${Math.max(1, (sil.duration / selectedItem.duration) * 100)}%`
                                                }}
                                                className="absolute top-0 bottom-0 bg-rose-500/80 border-r border-rose-300/60"
                                                title={`Sessizlik: ${sil.duration.toFixed(2)}sn`}
                                            />
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* AYARLAR & SLIDERLAR */}
                            <div className="flex flex-col gap-3 bg-[#10121a] border border-[#1d202d] p-3.5 rounded-xl">
                                {/* HASSASİYET SEÇİMİ */}
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-slate-300 font-semibold">Sessizlik Hassasiyeti</span>
                                        <span className="text-amber-400 font-mono text-[10px]">Eşik: %{Math.round(threshold * 100)}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[
                                            { label: 'Hassas', val: 0.02 },
                                            { label: 'Dengeli', val: 0.04 },
                                            { label: 'Agresif', val: 0.08 }
                                        ].map((btn) => (
                                            <button
                                                key={btn.label}
                                                type="button"
                                                onClick={() => setThreshold(btn.val)}
                                                className={`py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                                    Math.abs(threshold - btn.val) < 0.01
                                                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                                                        : 'bg-[#151722] text-slate-400 border-[#222536] hover:text-white'
                                                }`}
                                            >
                                                {btn.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* MİNİMUM DURAKSAMA SÜRESİ */}
                                <div className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-slate-300 font-semibold">Min. Duraksama Süresi</span>
                                        <span className="text-white font-mono text-[10px]">{minDuration.toFixed(2)} sn</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0.20"
                                        max="1.50"
                                        step="0.05"
                                        value={minDuration}
                                        onChange={(e) => setMinDuration(parseFloat(e.target.value))}
                                        className="accent-amber-400 w-full cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                                    />
                                    <span className="text-[9px] text-slate-500">Bu süreden kısa duraksamalara dokunulmaz.</span>
                                </div>

                                {/* NEFES PAYI (PADDING) */}
                                <div className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-slate-300 font-semibold">Nefes Payı (Tampon)</span>
                                        <span className="text-white font-mono text-[10px]">{padding.toFixed(2)} sn</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0.02"
                                        max="0.25"
                                        step="0.02"
                                        value={padding}
                                        onChange={(e) => setPadding(parseFloat(e.target.value))}
                                        className="accent-amber-400 w-full cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                                    />
                                    <span className="text-[9px] text-slate-500">Kelimenin ilk ve son hecelerinin kesilmesini önler.</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* ALT AKSİYONLAR */}
                <div className="p-3.5 px-5 border-t border-[#1b1c23] bg-[#101117] flex items-center justify-between">
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg transition cursor-pointer"
                    >
                        Vazgeç
                    </button>

                    <button
                        type="button"
                        onClick={handleApply}
                        disabled={!selectedItem || !silentIntervals.length}
                        className="bg-amber-500 hover:bg-amber-400 active:scale-[0.98] disabled:opacity-30 disabled:hover:bg-amber-500 text-black font-extrabold px-4 py-2 rounded-xl text-xs transition cursor-pointer shadow-sm flex items-center gap-1.5"
                    >
                        <Scissors size={14} />
                        <span>
                            {silentIntervals.length > 0
                                ? `${silentIntervals.length} Duraksamayı Kes`
                                : 'Duraksama Bulunamadı'}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
