import React from 'react';
import { Cpu, X, Download, CheckCircle2, FolderOpen, AlertTriangle, Ban, Sparkles } from 'lucide-react';
import { OUTPUT_SIZES, normalizeFormat } from '../lib/project.js';
import { estimateSizeMB } from '../lib/exporter.js';
import { fmtTime, fmtDuration } from '../lib/util.js';

const QUALITY = [
    { id: 'ultra', title: 'Ultra', desc: 'CRF 15 · en yüksek bitrate' },
    { id: 'high', title: 'Yüksek', desc: 'CRF 18 · dengeli (önerilen)' },
    { id: 'balanced', title: 'Hızlı', desc: 'CRF 21 · küçük dosya' },
];

const Seg = ({ value, options, onChange, disabled }) => (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
        {options.map((o) => (
            <button key={o.id} disabled={disabled} onClick={() => onChange(o.id)}
                className={`py-2 px-1 rounded-lg border text-center cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed ${value === o.id ? 'bg-[#241c3d] border-[#6d28d9] text-[#f3e8ff] shadow-sm font-semibold' : 'bg-[#14121d] border-[#221e30] text-slate-400 hover:border-[#352f4a]'}`}>
                <div className="text-xs font-bold">{o.title}</div>
                {o.desc && <div className="text-[9px] text-slate-500 mt-0.5">{o.desc}</div>}
            </button>
        ))}
    </div>
);

export default function ExportModal({ open, onClose, project, duration, stats, exp, setExp, encoders, setFormat, rendering, progress, result, error, onStart, onCancel, onReveal }) {
    if (!open) return null;
    const fmt = project.settings.outputFormat;
    const normFmt = normalizeFormat(fmt);
    const [w, h] = (OUTPUT_SIZES[exp.resolution] && OUTPUT_SIZES[exp.resolution][normFmt]) || [1080, 1920];
    const size = estimateSizeMB(duration, exp.resolution, exp.quality);

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-[#0d0e13] border border-[#20222d] rounded-2xl w-full max-w-lg p-5 shadow-2xl flex flex-col gap-3.5 max-h-[94vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2"><Cpu size={18} className="text-slate-300" /><h3 className="text-base font-extrabold text-white">Dışa Aktar</h3></div>
                    <button onClick={onClose} disabled={rendering} className="text-slate-400 hover:text-white cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"><X size={18} /></button>
                </div>

                <div className="flex items-center justify-between bg-[#161724] border border-[#2b2d42] p-2.5 px-3.5 rounded-xl">
                    <span className="text-xs text-slate-300 font-semibold">Proje Kadrajı (En Boy Oranı)</span>
                    <span className="text-xs font-mono font-bold text-[#d8b4fe] bg-[#1a142c] border border-[#3b2a5d] px-2.5 py-0.5 rounded-lg">
                        {normFmt}
                    </span>
                </div>

                <div>
                    <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] text-slate-400">Çözünürlük</label>
                        {(exp.resolution === '2K' || exp.resolution === '4K') && (
                            <span className="text-[10px] text-amber-300 font-semibold flex items-center gap-1">
                                <Sparkles size={11} className="text-amber-400" /> 2K/4K Lanczos Süper Çözünürlük
                            </span>
                        )}
                    </div>
                    <Seg disabled={rendering} value={exp.resolution} onChange={(v) => setExp({ ...exp, resolution: v })}
                        options={[
                            { id: '1080p', title: '1080p', desc: ((OUTPUT_SIZES['1080p'] && OUTPUT_SIZES['1080p'][normFmt]) || [1080, 1920]).join('×') + ' · FHD' },
                            { id: '2K', title: '2K (QHD)', desc: ((OUTPUT_SIZES['2K'] && OUTPUT_SIZES['2K'][normFmt]) || [1440, 2560]).join('×') + ' · Süper Net' },
                            { id: '4K', title: '4K (UHD)', desc: ((OUTPUT_SIZES['4K'] && OUTPUT_SIZES['4K'][normFmt]) || [2160, 3840]).join('×') + ' · Sinema' },
                        ]} />
                </div>

                {(exp.resolution === '2K' || exp.resolution === '4K') && (
                    <div className="bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-[#141824] border border-amber-500/25 rounded-xl p-2.5 flex items-center justify-between animate-in fade-in duration-200">
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                                <Sparkles size={12} className="text-amber-400" />
                                <span>1080p → {exp.resolution} Akıllı Netleştirme</span>
                            </div>
                            <span className="text-[10px] text-slate-400">
                                Kaynak video Lanczos & adaptif kenar keskinleştirme ile kayıpsız büyütülür.
                            </span>
                        </div>
                        <button
                            type="button"
                            disabled={rendering}
                            onClick={() => setExp({ ...exp, upscaleClarity: exp.upscaleClarity === false ? true : false })}
                            className={`text-[10px] font-bold px-2 py-1 rounded-md border cursor-pointer transition whitespace-nowrap ml-2 ${
                                exp.upscaleClarity !== false
                                    ? 'bg-amber-400 text-black border-amber-300 shadow-sm'
                                    : 'bg-[#181a26] text-slate-400 border-slate-700'
                            }`}
                        >
                            {exp.upscaleClarity !== false ? 'Netleştirme: AÇIK' : 'Netleştirme: KAPALI'}
                        </button>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Kare hızı</label>
                        <Seg disabled={rendering} value={exp.fps} onChange={(v) => setExp({ ...exp, fps: Number(v) })} options={[24, 30, 60].map((f) => ({ id: f, title: `${f} FPS` }))} />
                    </div>
                    <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Kodlayıcı</label>
                        <select disabled={rendering} value={exp.encoder} onChange={(e) => setExp({ ...exp, encoder: e.target.value })}
                            className="w-full bg-[#141824] border border-slate-700 rounded-lg px-2 py-2.5 text-xs text-white">
                            {(encoders.length ? encoders : [{ id: 'libx264', label: 'CPU (x264)' }]).map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                        </select>
                    </div>
                </div>
                <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Kalite</label>
                    <Seg disabled={rendering} value={exp.quality} onChange={(v) => setExp({ ...exp, quality: v })} options={QUALITY} />
                </div>

                <div className="bg-[#121521] border border-slate-800 rounded-xl p-3 text-[11px] text-slate-400 grid grid-cols-2 gap-y-1">
                    <span>Çıktı</span><span className="text-white text-right font-mono">{w}×{h} · {exp.fps} FPS</span>
                    <span>Süre</span><span className="text-white text-right font-mono">{fmtTime(duration)}</span>
                    <span>İçerik</span><span className="text-white text-right">{stats.clips} klip · {stats.texts} metin · {stats.images} görsel · {stats.zooms} PIP · {stats.audios} ses</span>
                    <span>Tahmini boyut (üst sınır)</span><span className="text-white text-right font-mono">≈ {size < 1000 ? `${Math.round(size)} MB` : `${(size / 1024).toFixed(1)} GB`}</span>
                    {(exp.resolution === '2K' || exp.resolution === '4K') && (
                        <>
                            <span>Süper Çözünürlük</span>
                            <span className="text-amber-300 font-semibold text-right font-mono">Lanczos AI Upscaling</span>
                        </>
                    )}
                </div>

                {rendering && (
                    <div className="bg-[#121319] p-3 rounded-xl border border-[#1f212a] flex flex-col gap-2">
                        <div className="flex justify-between text-xs">
                            <span className="text-[#c4b5fd]">{w}×{h} işleniyor…</span>
                            <span className="font-bold text-white">%{progress.pct}</span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div style={{ width: `${progress.pct}%` }} className="h-full bg-[#8b5cf6] transition-all" />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400">
                            <span>{progress.speed ? `${progress.speed.toFixed(2)}× gerçek zaman` : 'Hazırlanıyor…'}</span>
                            <span>{progress.eta !== null && progress.eta !== undefined ? `Kalan ≈ ${fmtDuration(progress.eta)}` : ''}</span>
                        </div>
                    </div>
                )}

                {result && !rendering && (
                    <div className="bg-[#141824] p-3 rounded-xl border border-emerald-500/40 text-xs text-emerald-300 flex flex-col gap-2">
                        <div className="flex items-start gap-2 font-bold"><CheckCircle2 size={16} className="shrink-0" /><span className="break-all">Kaydedildi: {result.outputPath}</span></div>
                        <button onClick={() => onReveal(result.outputPath)} className="self-start flex items-center gap-1.5 text-[11px] text-emerald-200 hover:text-white cursor-pointer"><FolderOpen size={13} /> Klasörde göster</button>
                    </div>
                )}

                {error && (
                    <div className="bg-rose-950/60 p-3 rounded-xl border border-rose-500/40 text-[11px] text-rose-200 flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 font-bold"><AlertTriangle size={14} /> Render başarısız</div>
                        <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-rose-200/80 max-h-40 overflow-auto select-text">{error}</pre>
                    </div>
                )}

                {rendering ? (
                    <button onClick={onCancel} className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-2"><Ban size={15} /> İptal Et</button>
                ) : (
                    <button onClick={onStart} className="w-full py-2.5 bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-[0.99] text-white font-extrabold text-xs rounded-lg shadow-[0_2px_12px_rgba(124,58,237,0.35)] cursor-pointer flex items-center justify-center gap-2 transition">
                        <Download size={15} /> {w}×{h} MP4 Render Al
                    </button>
                )}
            </div>
        </div>
    );
}
