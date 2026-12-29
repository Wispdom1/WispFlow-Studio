import React, { useState } from 'react';
import { Smartphone, Monitor, Upload, Film, Music2, Image as ImageIcon, X, Plus, AlertTriangle, Video, Layers, Sparkles } from 'lucide-react';
import { patchSettings, normalizeFormat, isVerticalFormat } from '../lib/project.js';
import { fmtTime } from '../lib/util.js';
import { Slider, Card, Btn } from './ui.jsx';
import LibraryPanel from './LibraryPanel.jsx';


const KIND_ICON = { video: Film, audio: Music2, image: ImageIcon };

export default function LeftPanel({
    project, apply, media, usage, onImport, onAddMedia, onRemoveMedia,
    libItems, libManage, setLibManage, onUseLibItem, onAddLibItem, onRemoveLibItem,
    player
}) {
    const [activeTab, setActiveTab] = useState('kadraj');
    const s = project.settings;
    const set = (patch, key) => apply((p) => patchSettings(p, patch), `s:${key || Object.keys(patch)[0]}`, 900);
    const vertical = isVerticalFormat(s.outputFormat);

    return (
        <aside className="w-80 bg-[#0d0e13] border-r border-[#1b1c23] p-3 flex flex-col gap-3 overflow-y-auto shrink-0 select-none">
            {/* WispFlow Modül Seçici (Sekmeler) */}
            <div className="flex bg-[#121319] p-1 rounded-lg border border-[#1e2028] shrink-0">
                <button
                    onClick={() => setActiveTab('kadraj')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        activeTab === 'kadraj' ? 'bg-[#221b38] text-[#e9d5ff] border border-[#581c87]/60 shadow-sm font-semibold' : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                >
                    <Smartphone size={13} /> Kadraj & Düzen
                </button>
                <button
                    onClick={() => setActiveTab('medya')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        activeTab === 'medya' ? 'bg-[#221b38] text-[#e9d5ff] border border-[#581c87]/60 shadow-sm font-semibold' : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                >
                    <Film size={13} /> Medya ({media.length})
                </button>
            </div>

            {/* TAB 1: KADRAJ & DÜZEN */}
            {activeTab === 'kadraj' && (
                <div className="flex flex-col gap-3">
                    {/* EN BOY ORANI (KADRAJ) */}
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between px-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Kadraj Oranı</span>
                            <span className="text-[10px] font-mono font-bold text-[#d8b4fe] bg-[#1a152b] px-2 py-0.5 rounded border border-[#3b2b5a]">
                                {normalizeFormat(s.outputFormat)}
                            </span>
                        </div>

                        <div className="bg-[#111218] border border-[#1e2029] rounded-xl p-2.5 flex flex-col gap-2">
                            {/* BÖLÜM 1: Masaüstü & PC (Yatay) */}
                            <div className="flex items-center gap-1.5 px-0.5 text-[10px] font-bold text-slate-400">
                                <Monitor size={11} className="text-[#a78bfa]" />
                                <span>Masaüstü & PC</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                                {[
                                    { id: '16:9',   label: '16:9',   w: 16, h: 9 },
                                    { id: '4:3',    label: '4:3',    w: 13, h: 9.5 },
                                    { id: '2.35:1', label: '2.35:1', w: 18, h: 7.5 },
                                    { id: '2:1',    label: '2:1',    w: 16, h: 8 },
                                    { id: '1.85:1', label: '1.85:1', w: 15, h: 8 },
                                ].map((item) => {
                                    const active = normalizeFormat(s.outputFormat) === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => set({ outputFormat: item.id })}
                                            className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xl border text-[11px] font-bold transition cursor-pointer select-none ${
                                                active ? 'bg-[#241c3d] border-[#6d28d9] text-[#f3e8ff] shadow-sm font-bold' : 'bg-[#14121d] border-[#221e30] text-slate-400 hover:text-slate-200 hover:bg-[#1a1726] hover:border-[#352f4a]'
                                            }`}
                                        >
                                            <span
                                                className={`rounded-[2px] border transition-colors shrink-0 ${
                                                    active ? 'border-[#c4b5fd] bg-[#7c3aed]/40' : 'border-slate-500 bg-slate-600/20'
                                                }`}
                                                style={{ width: `${item.w}px`, height: `${item.h}px` }}
                                            />
                                            <span>{item.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* TELEFON VE PC OLANLARI AYIRAN ÇİZGİ */}
                            <div className="h-px bg-[#1e2029] my-0.5" />

                            {/* BÖLÜM 2: Telefon & Kare (Mobil) */}
                            <div className="flex items-center gap-1.5 px-0.5 text-[10px] font-bold text-slate-400">
                                <Smartphone size={11} className="text-[#a78bfa]" />
                                <span>Telefon & Kare</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                                {[
                                    { id: '9:16',   label: '9:16',   w: 9,  h: 16 },
                                    { id: '1:1',    label: '1:1',    w: 11, h: 11 },
                                    { id: '3:4',    label: '3:4',    w: 9.5, h: 13 },
                                    { id: '4:5',    label: '4:5',    w: 9.5, h: 12 },
                                    { id: '5.8 inç',label: '5.8 inç',w: 8,  h: 16 },
                                ].map((item) => {
                                    const active = normalizeFormat(s.outputFormat) === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => set({ outputFormat: item.id })}
                                            className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xl border text-[11px] font-bold transition cursor-pointer select-none ${
                                                active ? 'bg-[#241c3d] border-[#6d28d9] text-[#f3e8ff] shadow-sm font-bold' : 'bg-[#14121d] border-[#221e30] text-slate-400 hover:text-slate-200 hover:bg-[#1a1726] hover:border-[#352f4a]'
                                            }`}
                                        >
                                            <span
                                                className={`rounded-[2px] border transition-colors shrink-0 ${
                                                    active ? 'border-[#c4b5fd] bg-[#7c3aed]/40' : 'border-slate-500 bg-slate-600/20'
                                                }`}
                                                style={{ width: `${item.w}px`, height: `${item.h}px` }}
                                            />
                                            <span>{item.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* DÜZEN MODU SEÇİCİ */}
                    <div className="flex flex-col gap-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 px-0.5">Düzen Modu</div>
                        {[
                            { id: 'serbest',      title: 'Standart',              desc: 'Serbest konum & ölçek' },
                            { id: 'kamera-oyun',  title: 'Yüz Kamerası + Oyun',  desc: 'Üstte kamera, altta oyun' },
                            { id: 'sadece-oyun',  title: 'Sinematik Zemin',       desc: 'Bulanık zemin üzerinde' },
                        ].map((m) => {
                            const active = (s.layoutMode || 'serbest') === m.id;
                            const needsVertical = m.id !== 'serbest';
                            const disabled = needsVertical && !vertical;
                            return (
                                <div
                                    key={m.id} onClick={() => !disabled && set({ layoutMode: m.id })}
                                    className={`p-2.5 rounded-xl border transition-all ${
                                        disabled
                                            ? 'opacity-40 cursor-not-allowed bg-[#0f0d19] border-[#1a1726]'
                                            : active
                                                ? 'bg-[#1c162e] border-[#5b21b6] shadow-sm cursor-pointer'
                                                : 'bg-[#13111b] border-[#211d2d] hover:border-[#38314e] cursor-pointer'
                                    }`}
                                    title={disabled ? 'Bu mod sadece 9:16 / dikey formatta çalışır' : ''}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-300'}`}>{m.title}</span>
                                        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#a78bfa] shadow-[0_0_8px_#7c3aed]"></span>}
                                    </div>
                                    <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                                        {disabled ? '⚠ Sadece 9:16 dikey formatta aktif' : m.desc}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* DÜZEN AYARLARI */}
                    <Card>
                        {s.layoutMode === 'kamera-oyun' && vertical ? (
                            <>
                                <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                                    <Video size={12} /> Kamera Ayarları
                                </div>
                                <Slider
                                    label="Kamera yüksekliği"
                                    value={Math.round(s.camRatio * 100)}
                                    min={20} max={50}
                                    onChange={(v) => set({ camRatio: v / 100 }, 'camRatio')}
                                    fmt={(v) => `%${v}`}
                                />
                                <div className="grid grid-cols-2 gap-1.5 mt-1">
                                    {[['fit', 'Tamamı göster'], ['cover', 'Doldur (kırp)']].map(([id, label]) => (
                                        <button
                                            key={id} onClick={() => set({ gameFit: id }, 'gameFit')}
                                            className={`py-1.5 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer transition ${
                                                s.gameFit === id
                                                    ? 'bg-[#222432] border-[#3f435c] text-white'
                                                    : 'bg-[#151722] border-[#272938] text-slate-400 hover:border-slate-500'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="flex justify-between items-center">
                                    <span className="text-[11px] font-semibold text-slate-300">Görüntü</span>
                                    <div className="flex gap-1">
                                        {[['fit', 'Sığdır'], ['cover', 'Doldur']].map(([id, label]) => (
                                            <button
                                                key={id} onClick={() => set({ gameFit: id }, 'gameFit')}
                                                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer border transition ${
                                                    (s.gameFit || 'fit') === id
                                                        ? 'bg-[#222432] text-white border-[#3f435c] shadow-sm'
                                                        : 'bg-[#151722] border-[#272938] text-slate-400 hover:border-slate-500'
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <Slider
                                    label="Arka plan bulanıklığı"
                                    value={s.blur || 0}
                                    min={0} max={60}
                                    onChange={(v) => set({ blur: v }, 'blur')}
                                    fmt={(v) => `${v}`}
                                />
                                {(s.blur || 0) > 0 && (
                                    <Slider
                                        label="Arka plan kararması"
                                        value={Math.round((s.bgDim || 0.35) * 100)}
                                        min={0} max={90}
                                        onChange={(v) => set({ bgDim: v / 100 }, 'bgDim')}
                                        fmt={(v) => `%${v}`}
                                    />
                                )}
                            </>
                        )}
                    </Card>
                </div>
            )}

            {/* TAB 2: MEDYA HAVUZU & KÜTÜPHANE */}
            {activeTab === 'medya' && (
                <div className="flex flex-col gap-3">
                    {/* Üst Bar */}
                    <div className="flex items-center justify-between border-b border-[#252836] pb-2">
                        <div className="flex items-center gap-2">
                            <Film size={14} className="text-slate-400" />
                            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-200">Klipler & Dosyalar</h2>
                        </div>
                        <Btn tone="cyan" onClick={onImport}><Upload size={12} /> İçe aktar</Btn>
                    </div>

                    {/* Medya Listesi */}
                    <div className="flex flex-col gap-1.5">
                        {media.length === 0 && (
                            <div className="text-[10px] text-slate-500 p-4 rounded-xl border border-dashed border-[#2b2e3e] text-center">
                                Videoları buraya sürükle veya <b className="text-[#c4b5fd] underline cursor-pointer" onClick={onImport}>İçe aktar</b>
                            </div>
                        )}
                        {media.map((m) => {
                            const Ic = KIND_ICON[m.kind] || Film;
                            const used = usage.get(m.id) || 0;
                            return (
                                <div
                                    key={m.id} draggable={!m.missing}
                                    onDragStart={(e) => {
                                        e.dataTransfer.setData('application/x-wispflow-media', m.id);
                                        e.dataTransfer.setData('application/x-wispcut-media', m.id);
                                        e.dataTransfer.effectAllowed = 'copy';
                                    }}
                                    onDoubleClick={() => !m.missing && onAddMedia(m)}
                                    title="Zaman çizgisine sürükle veya çift tıkla"
                                    className={`group flex items-center gap-2 p-1.5 rounded-xl border bg-[#14151f] hover:border-[#35384c] hover:bg-[#191a25] cursor-grab transition ${
                                        m.missing ? 'border-rose-500/50' : 'border-[#252836]'
                                    }`}
                                >
                                    <div className="w-14 h-9 rounded-lg bg-black overflow-hidden shrink-0 flex items-center justify-center border border-[#272938]">
                                        {m.thumb ? (
                                            <img src={m.thumb} alt="" draggable={false} className="w-full h-full object-cover" />
                                        ) : m.kind === 'image' ? (
                                            <img src={m.url} alt="" draggable={false} className="w-full h-full object-cover" />
                                        ) : (
                                            <Ic size={15} className="text-slate-500" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[11px] font-semibold text-slate-200 truncate">{m.name}</div>
                                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                            {m.missing ? (
                                                <span className="text-rose-400 flex items-center gap-1"><AlertTriangle size={10} /> Dosya yok</span>
                                            ) : (
                                                <>
                                                    <Ic size={10} />
                                                    {m.kind !== 'image' && fmtTime(m.duration, false)}
                                                    {m.width ? ` · ${m.width}×${m.height}` : ''}
                                                    {used ? ` · ${used}×` : ''}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => !m.missing && onAddMedia(m)}
                                        title="Zaman çizgisine ekle"
                                        className="text-slate-500 hover:text-slate-200 cursor-pointer p-1 transition"
                                    >
                                        <Plus size={13} />
                                    </button>
                                    <button
                                        onClick={() => onRemoveMedia(m.id)}
                                        title="Havuzdan kaldır"
                                        className="text-slate-500 hover:text-rose-400 cursor-pointer p-1 opacity-0 group-hover:opacity-100 transition"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    {/* KÜTÜPHANE / SFX PANELİ */}
                    <div className="border-t border-[#252836] pt-2.5 mt-1">
                        <LibraryPanel
                            player={player}
                            items={libItems}
                            manage={libManage}
                            setManage={setLibManage}
                            onUse={onUseLibItem}
                            onAdd={onAddLibItem}
                            onRemove={onRemoveLibItem}
                        />
                    </div>
                </div>
            )}
        </aside>
    );
}
