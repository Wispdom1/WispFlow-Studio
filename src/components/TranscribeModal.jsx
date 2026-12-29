import React, { useState, useEffect } from 'react';
import { Captions, X, Loader2, CheckCircle2, AlertCircle, Languages, Cpu } from 'lucide-react';
import { Btn } from './ui.jsx';

const MODEL_OPTIONS = [
    { id: 'tiny', label: 'Ultra Hızlı (Tiny ~40 MB) · Önerilen', desc: 'Saniyeler içinde yazar; düşük donanımlı bilgisayarlarda kasmadan çalışır.' },
    { id: 'base', label: 'Dengeli (Base ~75 MB)', desc: 'Türkçe için ideal hız ve doğruluk dengesi.' },
    { id: 'small', label: 'Yüksek Kalite (Small ~245 MB)', desc: 'En yüksek doğruluk; güçlü işlemciler için uygundur.' },
];

const LANG_OPTIONS = [
    { id: 'tr', label: 'Türkçe (Varsayılan)' },
    { id: 'auto', label: 'Otomatik Algıla' },
    { id: 'en', label: 'İngilizce' },
    { id: 'de', label: 'Almanca' },
    { id: 'fr', label: 'Fransızca' },
    { id: 'es', label: 'İspanyolca' },
    { id: 'ar', label: 'Arapça' },
    { id: 'ru', label: 'Rusça' },
    { id: 'ja', label: 'Japonca' },
    { id: 'ko', label: 'Korece' },
    { id: 'zh', label: 'Çince' },
];

export default function TranscribeModal({ open, onClose, videoPath, videoItem, onResult }) {
    const [model, setModel] = useState('tiny');
    const [lang, setLang] = useState('tr');
    const [wordLevel, setWordLevel] = useState(false);
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState({ msg: '', pct: 0 });
    const [error, setError] = useState(null);
    const [done, setDone] = useState(false);
    const [segCount, setSegCount] = useState(0);

    useEffect(() => {
        if (!open) { setRunning(false); setError(null); setDone(false); setProgress({ msg: '', pct: 0 }); setWordLevel(false); }
    }, [open]);

    // transcribe-progress dinle
    useEffect(() => {
        if (!window.electronAPI) return;
        const off = window.electronAPI.on('transcribe-progress', (p) => setProgress(p));
        return off;
    }, []);

    const start = async () => {
        if (!videoPath) return;
        setError(null); setDone(false); setRunning(true);
        setProgress({ msg: 'Başlatılıyor...', pct: 1 });
        try {
            const res = await window.electronAPI.invoke('transcribe-video', {
                videoPath,
                modelSize: model,
                language: lang,
                wordLevel,
            });
            if (res?.ok && res.segments?.length) {
                setSegCount(res.segments.length);
                setDone(true);
                onResult(res.segments, videoItem);
            } else {
                setError(res?.error || 'Konuşma algılanamadı veya sonuç boş.');
            }
        } catch (e) {
            setError(String(e?.message || e));
        } finally {
            setRunning(false);
        }
    };

    const cancel = async () => {
        await window.electronAPI?.invoke('cancel-transcribe');
        setRunning(false);
        setProgress({ msg: '', pct: 0 });
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
            <div className="bg-[#0c0e16] border border-[#C8A96E]/20 rounded-2xl shadow-2xl w-full max-w-md mx-4 flex flex-col gap-0 overflow-hidden">
                {/* Başlık */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#15161f] border border-[#252735] flex items-center justify-center">
                            <Captions size={16} className="text-slate-300" />
                        </div>
                        <div>
                            <div className="font-bold text-white text-sm">Otomatik Altyazı</div>
                            <div className="text-[10px] text-slate-400">Yerel Whisper AI · İnternet gerekmez</div>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={running} className="text-slate-500 hover:text-white disabled:opacity-30 cursor-pointer">
                        <X size={18} />
                    </button>
                </div>

                <div className="flex flex-col gap-4 p-5">
                    {/* Video yok uyarısı */}
                    {!videoPath && (
                        <div className="flex items-center gap-2 bg-amber-900/30 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-300">
                            <AlertCircle size={14} />
                            Önce zaman çizelgesinde bir video klibini seç.
                        </div>
                    )}

                    {/* Model seçimi */}
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                            <Cpu size={12} className="text-[#D4B87A]" /> Model
                        </div>
                        {MODEL_OPTIONS.map((m) => (
                            <label key={m.id} className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${model === m.id ? 'bg-[#222432] border-[#3f435c] text-white shadow-sm' : 'bg-[#121319] border-[#1e202a] text-slate-300 hover:border-[#2e3142]'}`}>
                                <input type="radio" name="model" value={m.id} checked={model === m.id} onChange={() => setModel(m.id)} className="mt-0.5 accent-slate-200" />
                                <div>
                                    <div className="text-[11px] font-bold text-slate-200">{m.label}</div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">{m.desc}</div>
                                </div>
                            </label>
                        ))}
                    </div>

                    {/* Dil seçimi */}
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                            <Languages size={12} className="text-[#D4B87A]" /> Konuşma Dili
                        </div>
                        <select value={lang} onChange={(e) => setLang(e.target.value)}
                            className="bg-[#090b10] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-slate-400 outline-none">
                            {LANG_OPTIONS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                        </select>
                    </div>

                    {/* Kelime bazlı altyazı */}
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-800 bg-[#121521] cursor-pointer hover:border-slate-700 transition">
                        <input type="checkbox" checked={wordLevel} onChange={(e) => setWordLevel(e.target.checked)} className="accent-slate-200 w-3.5 h-3.5" />
                        <div>
                            <div className="text-[11px] font-bold text-slate-200">Kelime Bazlı Altyazı</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">Her kelime ayrı blok olarak eklenir — “gel git” efekti için idealdir.</div>
                        </div>
                    </label>

                    {/* Progress */}
                    {running && (
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2 text-xs text-slate-200">
                                <Loader2 size={13} className="animate-spin" />
                                {progress.msg || 'Çalışıyor...'}
                            </div>
                            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                <div className="h-full bg-white rounded-full transition-all duration-300"
                                    style={{ width: `${progress.pct || 0}%` }} />
                            </div>
                            <div className="text-[10px] text-slate-500">
                                Model ilk kullanımda indirilerek cache'e kaydedilir. Sonraki çalışmalarda hızlı başlar.
                            </div>
                        </div>
                    )}

                    {/* Başarı */}
                    {done && (
                        <div className="flex items-center gap-2 bg-emerald-900/30 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-300">
                            <CheckCircle2 size={14} />
                            {segCount} altyazı cümlesi timeline'a eklendi!
                        </div>
                    )}

                    {/* Hata */}
                    {error && (
                        <div className="flex items-start gap-2 bg-rose-900/30 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300">
                            <AlertCircle size={14} className="shrink-0 mt-0.5" />
                            <span className="whitespace-pre-line">{error}</span>
                        </div>
                    )}
                </div>

                {/* Butonlar */}
                <div className="flex gap-2 px-5 pb-5">
                    {running ? (
                        <Btn tone="rose" onClick={cancel} className="flex-1">İptal</Btn>
                    ) : done ? (
                        <Btn tone="cyan" onClick={onClose} className="flex-1">Kapat</Btn>
                    ) : (
                        <>
                            <Btn onClick={onClose} className="flex-1">Vazgeç</Btn>
                            <button
                                disabled={!videoPath}
                                onClick={start}
                                className="flex-1 flex items-center justify-center gap-2 bg-white hover:bg-slate-200 active:scale-[0.99] text-black font-extrabold text-xs px-4 py-2.5 rounded-lg transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 shadow-sm"
                            >
                                <Captions size={14} /> Altyazı Oluştur
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
