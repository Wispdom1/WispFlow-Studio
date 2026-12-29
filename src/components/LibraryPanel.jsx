import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Library, Music2, Image as ImageIcon, Sparkles, Plus, Trash2, Lock, Unlock, Film, Play, Volume2, X, Eye } from 'lucide-react';
import { EFFECT_CARDS } from '../lib/synth.js';
import { Btn } from './ui.jsx';

const TABS = [
    { id: 'video', label: 'Video', Ic: Film },
    { id: 'audio', label: 'Ses', Ic: Music2 },
    { id: 'image', label: 'Görsel', Ic: ImageIcon },
    { id: 'effect', label: 'Efekt', Ic: Sparkles },
];

const thumbCache = new Map();

function VideoThumb({ src }) {
    const [thumb, setThumb] = useState(() => (src ? thumbCache.get(src) : null));

    useEffect(() => {
        if (!src || thumb) return;
        let active = true;
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.muted = true;
        v.playsInline = true;
        if (src.startsWith('wispflow-media://')) v.crossOrigin = 'anonymous';
        v.src = src;

        const cleanup = () => {
            try {
                v.removeAttribute('src');
                v.load();
                v.remove();
            } catch (_) {}
        };

        const capture = () => {
            if (!active) { cleanup(); return; }
            try {
                const canvas = document.createElement('canvas');
                const w = 120, h = Math.round((120 * (v.videoHeight || 9)) / (v.videoWidth || 16)) || 68;
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(v, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                thumbCache.set(src, dataUrl);
                setThumb(dataUrl);
            } catch (_) {}
            cleanup();
        };

        v.onloadedmetadata = () => {
            if (!active) { cleanup(); return; }
            v.currentTime = Math.min(1.0, (v.duration || 1) * 0.2);
        };
        v.onseeked = capture;
        v.onerror = () => { cleanup(); };

        return () => {
            active = false;
            cleanup();
        };
    }, [src, thumb]);

    if (thumb) return <img src={thumb} alt="" className="w-full h-full object-cover" />;
    return <Film size={15} className="text-[#D4B87A] opacity-60" />;
}

export default function LibraryPanel({ items, manage, setManage, onUse, onAdd, onRemove, player }) {
    const [tab, setTab] = useState('video');
    const [previewItem, setPreviewItem] = useState(null);
    const [playingAudioId, setPlayingAudioId] = useState(null);
    const audioRef = useRef(null);

    const list = useMemo(() => {
        if (tab === 'effect') return EFFECT_CARDS;
        return (items || []).filter((x) => x.kind === tab);
    }, [items, tab]);

    // Sekme değiştiğinde çalan sesi durdur
    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
            setPlayingAudioId(null);
        }
    }, [tab]);

    // Oynatıcı çalmaya başladığında kütüphane önizleme sesini durdur (karıncalanma/çakışmayı önler)
    useEffect(() => {
        if (!player?.playing?.subscribe) return;
        const unsub = player.playing.subscribe(() => {
            if (player.playing.get()) {
                if (audioRef.current) {
                    audioRef.current.pause();
                    audioRef.current = null;
                    setPlayingAudioId(null);
                }
            }
        });
        return () => unsub();
    }, [player]);

    const handleUse = (it) => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
            setPlayingAudioId(null);
        }
        setPreviewItem(null);
        onUse(it);
    };

    const handleItemClick = (it) => {
        if (it.kind === 'audio') {
            if (playingAudioId === it.id && audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
                setPlayingAudioId(null);
                return;
            }
            if (audioRef.current) {
                audioRef.current.pause();
            }
            const a = new Audio(it.url || it.path);
            a.volume = 0.85;
            a.play().catch(() => {});
            a.onended = () => { setPlayingAudioId(null); audioRef.current = null; };
            audioRef.current = a;
            setPlayingAudioId(it.id);
            setPreviewItem(it);
        } else {
            // Video, Görsel veya Efekt için önizleme kartını aç
            setPreviewItem((prev) => (prev?.id === it.id ? null : it));
        }
    };

    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Library size={15} className="text-[#D4B87A]" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Kütüphane</h2>
                </div>
                <button
                    onClick={() => setManage((v) => !v)}
                    title={manage ? 'Yönetimi kapat' : 'Kütüphaneyi yönet (ses/görsel/video ekle-sil)'}
                    className={`flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg border cursor-pointer transition ${manage ? 'bg-[#C8A96E]/20 border-[#C8A96E] text-[#E8D4A8]' : 'border-slate-800 text-slate-400 hover:border-slate-600'}`}
                >
                    {manage ? <Unlock size={11} /> : <Lock size={11} />} {manage ? 'Yönetici' : 'Yönet'}
                </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
                {TABS.map((t) => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex items-center justify-center gap-1 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition ${tab === t.id ? 'bg-[#C8A96E]/20 border-[#C8A96E]/60 text-[#F5EDD8]' : 'bg-[#181820] border-[#252530] text-slate-400 hover:text-slate-200'}`}>
                        <t.Ic size={11} /> {t.label}
                    </button>
                ))}
            </div>

            {manage && tab !== 'effect' && (
                <Btn tone="cyan" onClick={() => onAdd(tab)}>
                    <Plus size={12} /> {tab === 'audio' ? 'Ses ekle' : tab === 'image' ? 'Görsel ekle' : 'Video ekle'}
                </Btn>
            )}

            {/* CANLI ÖNİZLEME PENCERESİ (Tıklanan video/görsel burada oynar) */}
            {previewItem && (
                <div className="bg-[#14141e] border border-[#C8A96E]/60 rounded-xl p-2.5 flex flex-col gap-2 shadow-lg animate-fadeIn">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#E8D4A8] truncate">
                            <Eye size={12} className="text-[#D4B87A] shrink-0" />
                            <span className="truncate">{previewItem.name}</span>
                        </div>
                        <button onClick={() => setPreviewItem(null)} className="text-slate-400 hover:text-white cursor-pointer p-0.5">
                            <X size={13} />
                        </button>
                    </div>

                    <div className="w-full rounded-lg bg-black/90 overflow-hidden border border-[#2e2e3e] flex items-center justify-center max-h-36 relative">
                        {previewItem.kind === 'video' ? (
                            <video
                                key={previewItem.url || previewItem.path}
                                src={previewItem.url || previewItem.path}
                                autoPlay
                                loop
                                controls
                                playsInline
                                className="w-full max-h-36 object-contain"
                            />
                        ) : previewItem.kind === 'image' ? (
                            <img
                                src={previewItem.url || previewItem.path}
                                alt=""
                                className="w-full max-h-36 object-contain p-1"
                            />
                        ) : previewItem.kind === 'audio' ? (
                            <div className="py-4 flex flex-col items-center gap-1.5 text-rose-300">
                                <Volume2 size={24} className="animate-bounce" />
                                <span className="text-[10px] text-slate-400">Önizleme çalıyor…</span>
                            </div>
                        ) : (
                            <div className="py-4 flex flex-col items-center gap-1 text-amber-300">
                                <Sparkles size={22} />
                                <span className="text-[10px] text-slate-300">{previewItem.hint || previewItem.name}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex gap-1.5">
                        <button
                            onClick={() => handleUse(previewItem)}
                            className="flex-1 flex items-center justify-center gap-1.5 bg-gradient-to-r from-[#C8A96E] to-[#A07840] hover:from-[#D4B87A] text-black font-extrabold text-[11px] py-1.5 rounded-lg cursor-pointer transition shadow"
                        >
                            <Plus size={13} /> Zaman Çizelgesine Ekle
                        </button>
                    </div>
                </div>
            )}

            <p className="text-[10px] text-slate-500 leading-relaxed">
                {tab === 'audio'
                    ? 'Tıkla dinle · + veya çift tıkla zaman çizelgesine ekle.'
                    : 'Tıkla izle/önizle · Sürükle, + veya çift tıkla ekle.'}
            </p>

            <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-0.5">
                {list.length === 0 && <p className="text-[11px] text-slate-500 py-3 text-center">Bu bölüm boş. Yönetici olarak dosya ekleyebilirsin.</p>}
                {list.map((it) => {
                    const isAudioPlaying = playingAudioId === it.id;
                    const isPreviewed = previewItem?.id === it.id;
                    return (
                        <div key={it.id}
                            draggable={it.kind !== 'effect'}
                            onDragStart={(e) => {
                                e.dataTransfer.setData('application/x-wispflow-lib-item', JSON.stringify(it));
                                e.dataTransfer.effectAllowed = 'copy';
                            }}
                            onClick={() => handleItemClick(it)}
                            onDoubleClick={() => handleUse(it)}
                            title="Tıkla önizle · Sürükle veya çift tıkla ekle"
                            className={`group flex items-center gap-2 p-1.5 rounded-xl border cursor-pointer transition ${isPreviewed ? 'border-[#C8A96E] bg-[#1d1d28] shadow-sm' : 'border-[#252530] bg-[#16161e] hover:border-slate-600'}`}>
                            
                            {/* KÜÇÜK RESİM / ICON */}
                            <div className="w-14 h-9 rounded-lg bg-black overflow-hidden shrink-0 flex items-center justify-center border border-[#2e2e3e] relative">
                                {it.kind === 'video' ? (
                                    <VideoThumb src={it.url || it.path} />
                                ) : it.kind === 'image' && it.path ? (
                                    <img src={it.url || it.path} alt="" className="w-full h-full object-contain" />
                                ) : it.kind === 'audio' ? (
                                    <div className={`w-full h-full flex items-center justify-center ${isAudioPlaying ? 'bg-rose-950/60' : 'bg-black'}`}>
                                        {isAudioPlaying ? (
                                            <Volume2 size={16} className="text-rose-400 animate-pulse" />
                                        ) : (
                                            <Play size={14} className="text-rose-300 ml-0.5" />
                                        )}
                                    </div>
                                ) : it.look ? (
                                    <Film size={15} className="text-[#E8D4A8]" />
                                ) : (
                                    <Sparkles size={15} className="text-amber-300" />
                                )}
                            </div>

                            <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-slate-200 truncate">{it.name}</div>
                                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                    <span>{it.category}{it.builtin ? ' · paket' : ''}</span>
                                    {isAudioPlaying && <span className="text-rose-400 font-bold ml-1 animate-pulse">Çalıyor…</span>}
                                </div>
                            </div>

                            <button onClick={(e) => { e.stopPropagation(); handleUse(it); }} title="Zaman çizelgesine ekle" className="text-slate-500 hover:text-[#E8D4A8] cursor-pointer p-1">
                                <Plus size={14} />
                            </button>
                            {manage && it.kind !== 'effect' && !it.builtin && (
                                <button onClick={(e) => { e.stopPropagation(); onRemove(it.id); }} title="Kütüphaneden sil" className="text-slate-600 hover:text-rose-400 cursor-pointer p-1 opacity-0 group-hover:opacity-100">
                                    <Trash2 size={13} />
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
