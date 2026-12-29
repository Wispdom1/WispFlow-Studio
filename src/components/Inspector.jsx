import React, { useState } from 'react';
import { Trash2, Copy, Bold, Italic, Sparkles, Volume2, Move, RotateCcw, Moon, Upload, Plus, Type, X, Sliders } from 'lucide-react';
import { patchItem, changeSpeed, maxSourceEnd, SPEEDS, MIN_DUR, itemEnd } from '../lib/project.js';
import { fmtTime, clamp } from '../lib/util.js';
import { fontChoices } from '../lib/textRaster.js';
import { getAllFontChoices, loadFontFromFile, loadGoogleFont } from '../lib/fonts.js';
import { TEXT_ANIMS, IMAGE_ANIMS } from '../lib/motion.js';
import { VIDEO_LOOKS } from '../lib/looks.js';
import { NumInput, Field, Slider, Card, Toggle, ColorInput, Btn } from './ui.jsx';

const TEXT_PRESETS = [
    { name: 'Başlık', patch: { fontFamily: 'Impact, sans-serif', fontSize: 96, bold: true, color: '#ffffff', strokeWidth: 7, strokeColor: '#000000', shadowBlur: 16, hasBg: false } },
    { name: 'Altyazı', patch: { fontFamily: "'Arial Black', sans-serif", fontSize: 60, bold: true, color: '#ffffff', strokeWidth: 0, shadowBlur: 0, hasBg: true, bgColor: '#000000', bgOpacity: 0.7, bgPadding: 16, bgRadius: 14 } },
    { name: 'Neon', patch: { fontFamily: "'Segoe UI', sans-serif", fontSize: 84, bold: true, color: '#67e8f9', strokeWidth: 0, shadowBlur: 34, shadowColor: '#8b5cf6', hasBg: false } },
    { name: 'Etiket', patch: { fontFamily: 'Impact, sans-serif', fontSize: 58, bold: false, color: '#111111', strokeWidth: 0, shadowBlur: 0, hasBg: true, bgColor: '#facc15', bgOpacity: 1, bgPadding: 14, bgRadius: 8 } },
];


function parseCustomSpeed(str) {
    if (!str || typeof str !== 'string') return NaN;
    let clean = str.trim().replace(/^[xX]/, '').replace(/[xX]$/, '').trim().replace(',', '.');
    if (clean.startsWith('.')) clean = '0' + clean;
    return parseFloat(clean);
}

function SpeedEditor({ speed = 1, onChange }) {
    const numSpeed = Number(speed) || 1;
    const [txt, setTxt] = useState(null);
    const displayVal = txt !== null ? txt : (numSpeed % 1 === 0 ? numSpeed.toFixed(0) : +numSpeed.toFixed(3));

    const handleCommit = (val) => {
        const n = parseCustomSpeed(val);
        if (Number.isFinite(n) && n >= 0.05 && n <= 20) {
            const rounded = Math.round(n * 1000) / 1000;
            onChange(rounded);
            setTxt(null);
        } else {
            setTxt(null);
        }
    };

    const isPreset = SPEEDS.some((sp) => Math.abs(numSpeed - sp) < 0.002);

    return (
        <div className="flex flex-col gap-2.5 bg-[#12141d] border border-[#212536] rounded-xl p-3 shadow-sm">
            {/* Üst Kısım: Başlık + Sayısal Manuel Giriş */}
            <div className="flex justify-between items-center">
                <div className="flex flex-col">
                    <span className="text-[11px] font-bold text-slate-200">Oynatma Hızı</span>
                    <span className="text-[9px] text-slate-400 font-mono">
                        {isPreset ? 'Hazır Hız Değeri' : `Özel Hız (${numSpeed}×)`}
                    </span>
                </div>

                <div className="flex items-center gap-1 bg-[#181a26] border border-[#2d3248] focus-within:border-slate-300 rounded-lg px-2 py-1 transition shadow-sm">
                    <span className="text-xs font-mono font-bold text-slate-400">×</span>
                    <input
                        type="text"
                        inputMode="decimal"
                        value={displayVal}
                        onFocus={(e) => {
                            setTxt(String(numSpeed));
                            e.target.select();
                        }}
                        onChange={(e) => {
                            const val = e.target.value;
                            setTxt(val);
                            const n = parseCustomSpeed(val);
                            if (Number.isFinite(n) && n >= 0.05 && n <= 20) {
                                onChange(Math.round(n * 1000) / 1000);
                            }
                        }}
                        onBlur={(e) => handleCommit(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                handleCommit(e.currentTarget.value);
                                e.currentTarget.blur();
                            }
                        }}
                        placeholder="1.0"
                        title="İstediğiniz hızı yazabilirsiniz (örn: 0.825 veya x1.5)"
                        className="w-16 bg-transparent font-mono font-bold text-xs text-white text-left outline-none"
                    />
                </div>
            </div>

            {/* Hassas Hız Kaydırıcısı (0.1x – 4.0x) */}
            <div className="flex flex-col gap-1">
                <input
                    type="range"
                    min="0.1"
                    max="4.0"
                    step="0.005"
                    value={Math.min(4.0, Math.max(0.1, numSpeed))}
                    onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        setTxt(null);
                        onChange(Math.round(n * 1000) / 1000);
                    }}
                    className="w-full h-1.5 bg-[#1f2334] rounded-lg appearance-none cursor-pointer accent-white"
                />
                <div className="flex justify-between text-[9px] font-mono text-slate-500 px-0.5 select-none">
                    <span>0.1×</span>
                    <span className={Math.abs(numSpeed - 1) < 0.01 ? 'text-white font-bold' : 'text-slate-400'}>1.0× (Normal)</span>
                    <span>4.0×</span>
                </div>
            </div>

            {/* Hızlı Seçim Butonları */}
            <div className="grid grid-cols-5 gap-1">
                {SPEEDS.map((sp) => {
                    const active = Math.abs(numSpeed - sp) < 0.002;
                    return (
                        <button
                            key={sp}
                            type="button"
                            onClick={() => { setTxt(null); onChange(sp); }}
                            className={`py-1 rounded-md font-mono font-bold border cursor-pointer text-[11px] transition ${
                                active
                                    ? 'bg-white text-black font-extrabold border-white shadow-sm'
                                    : 'bg-[#161824] text-slate-400 border-[#24283b] hover:border-slate-500 hover:text-white'
                            }`}
                        >
                            {sp}×
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function ColorGradingCard({ item, upd }) {
    const sharpen = item.sharpen ?? 0;
    const saturation = item.saturation ?? 100;
    const brightness = item.brightness ?? 0;
    const contrast = item.contrast ?? 100;
    const temperature = item.temperature ?? 0;

    const isModified = sharpen !== 0 || saturation !== 100 || brightness !== 0 || contrast !== 100 || temperature !== 0;

    const resetAll = () => {
        upd({
            sharpen: 0,
            saturation: 100,
            brightness: 0,
            contrast: 100,
            temperature: 0,
        }, 'color-grading');
    };

    const applyPreset = (preset) => {
        upd(preset, 'color-grading');
    };

    return (
        <Card className="border-amber-500/20 bg-gradient-to-b from-[#13141c] to-[#0f1015]">
            <div className="flex items-center justify-between pb-1.5 border-b border-[#212330]">
                <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5">
                    <Sliders size={13} className="text-amber-400" />
                    <span>Renk & Keskinlik (Grading)</span>
                </div>
                {isModified && (
                    <button
                        onClick={resetAll}
                        className="text-[10px] text-amber-400/80 hover:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer transition"
                        title="Tüm renk ve netlik ayarlarını sıfırla"
                    >
                        <RotateCcw size={10} /> Sıfırla
                    </button>
                )}
            </div>

            {/* Hızlı Renk Profilleri */}
            <div className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold text-slate-400">Hızlı Hazır Profiller</span>
                <div className="grid grid-cols-4 gap-1">
                    <button
                        type="button"
                        onClick={() => applyPreset({ sharpen: 75, contrast: 110, saturation: 110, brightness: 2, temperature: 0 })}
                        className="py-1 px-1 bg-[#181a24] hover:bg-[#222533] border border-[#2b2f42] rounded text-[10px] text-slate-300 hover:text-white font-medium truncate cursor-pointer transition"
                        title="Yüksek netlik ve kenar belirginliği"
                    >
                        🔪 Jilet Net
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset({ sharpen: 35, saturation: 140, contrast: 112, brightness: 4, temperature: 5 })}
                        className="py-1 px-1 bg-[#181a24] hover:bg-[#222533] border border-[#2b2f42] rounded text-[10px] text-slate-300 hover:text-white font-medium truncate cursor-pointer transition"
                        title="Canlı, doygun ve parlak renkler"
                    >
                        🎨 Canlı
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset({ sharpen: 40, temperature: -25, saturation: 92, contrast: 108, brightness: 0 })}
                        className="py-1 px-1 bg-[#181a24] hover:bg-[#222533] border border-[#2b2f42] rounded text-[10px] text-slate-300 hover:text-white font-medium truncate cursor-pointer transition"
                        title="Mavi ağırlıklı soğuk modern ton"
                    >
                        ❄️ Soğuk
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset({ sharpen: 35, temperature: 25, saturation: 95, contrast: 114, brightness: -2 })}
                        className="py-1 px-1 bg-[#181a24] hover:bg-[#222533] border border-[#2b2f42] rounded text-[10px] text-slate-300 hover:text-white font-medium truncate cursor-pointer transition"
                        title="Altın saat sinematik sıcak ton"
                    >
                        🌅 Sıcak
                    </button>
                </div>
            </div>

            {/* Keskinleştirme (Sharpening / Unsharp Mask) */}
            <div className="pt-1">
                <Slider
                    label="Keskinleştirme (Clarity / Netlik)"
                    value={sharpen}
                    min={0}
                    max={100}
                    step={1}
                    fmt={(v) => `%${v}`}
                    onChange={(v) => upd({ sharpen: v }, 'sharpen')}
                />
                <div className="text-[9px] text-slate-500 -mt-0.5 flex justify-between">
                    <span>Orijinal (%0)</span>
                    <span className="text-amber-400/80 font-mono">FFmpeg Unsharp Mask</span>
                    <span>Jilet Gibi (%100)</span>
                </div>
            </div>

            {/* Doygunluk (Saturation) */}
            <div>
                <Slider
                    label="Renk Doygunluğu (Saturation)"
                    value={saturation}
                    min={0}
                    max={200}
                    step={1}
                    fmt={(v) => `%${v}`}
                    onChange={(v) => upd({ saturation: v }, 'saturation')}
                />
                <div className="text-[9px] text-slate-500 -mt-0.5 flex justify-between">
                    <span>Siyah-Beyaz</span>
                    <span className="text-slate-400 font-mono">%100 Doğal</span>
                    <span>Ekstra Canlı</span>
                </div>
            </div>

            {/* Kontrast (Contrast) */}
            <div>
                <Slider
                    label="Kontrast"
                    value={contrast}
                    min={50}
                    max={150}
                    step={1}
                    fmt={(v) => `%${v}`}
                    onChange={(v) => upd({ contrast: v }, 'contrast')}
                />
                <div className="text-[9px] text-slate-500 -mt-0.5 flex justify-between">
                    <span>Yumuşak (%50)</span>
                    <span className="text-slate-400 font-mono">%100 Normal</span>
                    <span>Derin (%150)</span>
                </div>
            </div>

            {/* Parlaklık (Brightness) */}
            <div>
                <Slider
                    label="Parlaklık"
                    value={brightness}
                    min={-50}
                    max={50}
                    step={1}
                    fmt={(v) => (v > 0 ? `+${v}%` : `${v}%`)}
                    onChange={(v) => upd({ brightness: v }, 'brightness')}
                />
                <div className="text-[9px] text-slate-500 -mt-0.5 flex justify-between">
                    <span>Koyu (-50%)</span>
                    <span className="text-slate-400 font-mono">0 Standart</span>
                    <span>Aydınlık (+50%)</span>
                </div>
            </div>

            {/* Renk Sıcaklığı (Color Temperature) */}
            <div>
                <Slider
                    label="Renk Sıcaklığı"
                    value={temperature}
                    min={-50}
                    max={50}
                    step={1}
                    fmt={(v) => (v > 0 ? `+${v} (Sıcak)` : v < 0 ? `${v} (Soğuk)` : '0 (Nötr)')}
                    onChange={(v) => upd({ temperature: v }, 'temperature')}
                />
                <div className="text-[9px] text-slate-500 -mt-0.5 flex justify-between">
                    <span className="text-cyan-400/80">❄️ Soğuk Mavi</span>
                    <span className="text-slate-400 font-mono">0 Nötr</span>
                    <span className="text-amber-400/80">🔥 Sıcak Turuncu</span>
                </div>
            </div>
        </Card>
    );
}

export default function Inspector({ project, selected, mediaMap, apply, onDelete, onDuplicate, onMerge, onDetachAudio }) {
    if (!selected.length) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 px-4 gap-3">
                <Sparkles size={28} className="opacity-40 text-slate-200" />
                <p className="text-xs font-medium text-slate-400">Düzenlemek için zaman çizelgesinden bir bloğa tıkla.</p>
                <div className="text-[10px] text-slate-500 leading-relaxed text-left bg-[#222222] border border-[#282838] rounded-xl p-3 w-full">
                    <b className="text-slate-300">Kısayollar</b><br />
                    <b>Space</b> oynat/durdur · <b>S</b> böl<br />
                    <b>Del</b> sil · <b>Shift+Del</b> boşluğu kapat<br />
                    <b>Ctrl+Z / Ctrl+Y</b> geri/ileri al<br />
                    <b>Ctrl+D</b> çoğalt · <b>Ctrl+S</b> kaydet<br />
                    <b>← →</b> kare · <b>Shift+← →</b> 1 sn<br />
                    <b>Ctrl+Tekerlek</b> zaman çizelgesi zoom<br />
                    <b>Shift+Tık</b> çoklu seçim
                </div>
            </div>
        );
    }
    if (selected.length > 1) {
        const selItems = project.items.filter((i) => selected.includes(i.id));
        const allText = selItems.every((i) => i.type === 'text');
        const allVideo = selItems.every((i) => i.type === 'video');
        const allAudio = selItems.every((i) => i.type === 'audio');
        const allImage = selItems.every((i) => i.type === 'image');
        const canMerge = (allVideo || allAudio) && selItems.length >= 2;

        const updAll = (patch, key) => apply((p) => ({
            ...p,
            items: p.items.map((i) => selected.includes(i.id) ? { ...i, ...patch } : i),
        }), 'multi:' + key, 900);

        const common = (key) => {
            const vals = selItems.map((i) => i[key]);
            return vals.every((v) => v === vals[0]) ? vals[0] : selItems[0][key];
        };

        return (
            <div className="flex flex-col gap-3 text-xs">
                <Card>
                    <div className="font-bold text-slate-200">{selected.length} öğe seçili</div>
                    <p className="text-[11px] text-slate-400">Birlikte taşıyabilir, çoğaltabilir veya silebilirsin.</p>
                    <div className="flex gap-2 flex-wrap">
                        <Btn onClick={onDuplicate}><Copy size={12} /> Çoğalt</Btn>
                        {canMerge && onMerge && <Btn tone="cyan" onClick={() => onMerge(selected)}><Sparkles size={12} /> Birleştir</Btn>}
                        <Btn tone="rose" onClick={() => onDelete(false)}><Trash2 size={12} /> Sil</Btn>
                    </div>
                </Card>

                {allText && (
                    <>
                        <Card>
                            <div className="flex justify-between items-center mb-1">
                                <span className="text-[11px] text-slate-200 font-bold">Ortak Metin Stili</span>
                                <div className="flex gap-1">
                                    <button onClick={() => updAll({ bold: !common('bold') }, 'bold')} className={`p-1 rounded border cursor-pointer ${common('bold') ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] border-slate-700'}`} title="Kalın"><Bold size={12} /></button>
                                    <button onClick={() => updAll({ italic: !common('italic') }, 'italic')} className={`p-1 rounded border cursor-pointer ${common('italic') ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] border-slate-700'}`} title="İtalik"><Italic size={12} /></button>
                                </div>
                            </div>
                            <div className="grid grid-cols-4 gap-1">
                                {TEXT_PRESETS.map((p) => (
                                    <button key={p.name} onClick={() => updAll(p.patch, 'preset')} className="py-1 rounded border border-slate-700 bg-[#1e1e1e] hover:border-slate-400 text-[10px] font-bold text-slate-300 cursor-pointer">{p.name}</button>
                                ))}
                            </div>
                            <select value={common('fontFamily') || fontChoices[0]?.v} onChange={(e) => updAll({ fontFamily: e.target.value }, 'fontFamily')} className="bg-[#1e1e1e] border border-slate-700 rounded px-1.5 py-1.5 text-[11px] text-white">
                                {fontChoices.map((f) => <option key={f.v} value={f.v}>{f.l}</option>)}
                            </select>
                            <Slider label="Boyut" value={common('fontSize') || 58} min={12} max={260} step={1} fmt={(v) => `${v}px`} onChange={(v) => updAll({ fontSize: v }, 'fontSize')} />
                            <Slider label="Harf aralığı" value={common('letterSpacing') ?? 1} min={-4} max={30} step={0.5} fmt={(v) => `${v}px`} onChange={(v) => updAll({ letterSpacing: v }, 'letterSpacing')} />
                            <div className="flex items-center justify-between"><span className="text-slate-300">Yazı rengi</span><ColorInput value={common('color') || '#ffffff'} onChange={(v) => updAll({ color: v }, 'color')} /></div>
                        </Card>
                        <Card>
                            <div className="text-[11px] text-slate-200 font-bold mb-1">Kontur, Gölge & Arka Plan</div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-slate-400 w-16">Kontur</span>
                                <input type="range" min="0" max="16" step="0.5" value={common('strokeWidth') ?? 0} onChange={(e) => updAll({ strokeWidth: Number(e.target.value) }, 'strokeWidth')} className="accent-slate-200 flex-1" />
                                <ColorInput value={common('strokeColor') || '#000000'} onChange={(v) => updAll({ strokeColor: v }, 'strokeColor')} />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-slate-400 w-16">Gölge</span>
                                <input type="range" min="0" max="60" step="1" value={common('shadowBlur') ?? 0} onChange={(e) => updAll({ shadowBlur: Number(e.target.value) }, 'shadowBlur')} className="accent-slate-200 flex-1" />
                                <ColorInput value={common('shadowColor') || '#000000'} onChange={(v) => updAll({ shadowColor: v }, 'shadowColor')} />
                            </div>
                            <Toggle label="Arka plan kutusu" checked={!!common('hasBg')} onChange={(v) => updAll({ hasBg: v }, 'hasBg')} />
                            {!!common('hasBg') && (
                                <>
                                    <div className="flex items-center justify-between"><span className="text-slate-300">Kutu rengi</span><ColorInput value={common('bgColor') || '#000000'} onChange={(v) => updAll({ bgColor: v }, 'bgColor')} /></div>
                                    <Slider label="Kutu opaklığı" value={Math.round((common('bgOpacity') ?? 0.8) * 100)} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ bgOpacity: v / 100 }, 'bgOpacity')} />
                                    <Slider label="İç boşluk" value={common('bgPadding') ?? 16} min={0} max={60} step={1} fmt={(v) => `${v}px`} onChange={(v) => updAll({ bgPadding: v }, 'bgPadding')} />
                                    <Slider label="Köşe yuvarlaklığı" value={common('bgRadius') ?? 12} min={0} max={60} step={1} fmt={(v) => `${v}px`} onChange={(v) => updAll({ bgRadius: v }, 'bgRadius')} />
                                </>
                            )}
                        </Card>
                        <Card>
                            <div className="text-[11px] text-slate-200 font-bold mb-1">Konum & Opaklık</div>
                            <Slider label="Yatay konum (X)" value={Math.round((common('x') ?? 0.5) * 100)} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ x: v / 100 }, 'x')} />
                            <Slider label="Dikey konum (Y)" value={Math.round((common('y') ?? 0.8) * 100)} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ y: v / 100 }, 'y')} />
                            <Slider label="Döndürme" value={common('rotation') ?? 0} min={-180} max={180} step={1} fmt={(v) => `${v}°`} onChange={(v) => updAll({ rotation: v }, 'rotation')} />
                            <Slider label="Opaklık" value={common('opacity') ?? 100} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ opacity: v }, 'opacity')} />
                            <Slider label="Solarak Başlat (Fade In)" value={common('fadeIn') ?? 0} min={0} max={5} step={0.1} fmt={(v) => `${v}sn`} onChange={(v) => updAll({ fadeIn: v }, 'fadeIn')} />
                            <Slider label="Solarak Bitir (Fade Out)" value={common('fadeOut') ?? 0} min={0} max={5} step={0.1} fmt={(v) => `${v}sn`} onChange={(v) => updAll({ fadeOut: v }, 'fadeOut')} />
                        </Card>
                        <Card>
                            <div className="text-[11px] text-slate-400 font-bold mb-1">Ortak Animasyon</div>
                            <div className="grid grid-cols-3 gap-1">
                                {TEXT_ANIMS.map((a) => (
                                    <button key={a.id} onClick={() => updAll({ anim: a.id }, 'anim')}
                                        className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${(common('anim') || 'none') === a.id ? 'bg-amber-400 text-black border-amber-300' : 'bg-[#1e1e1e] text-slate-400 border-[#282838] hover:border-slate-600'}`}>{a.name}</button>
                                ))}
                            </div>
                            <Slider label="Animasyon süresi" value={common('animDur') || 0.2} min={0.05} max={2} step={0.05} fmt={(v) => `${v}sn`} onChange={(v) => updAll({ animDur: v }, 'animDur')} />
                        </Card>
                    </>
                )}

                {(allVideo || allAudio) && (
                    <Card>
                        <SpeedEditor
                            speed={common('speed') ?? 1}
                            onChange={(newSpeed) => apply((p) => ({
                                ...p,
                                items: p.items.map((i) => selected.includes(i.id) ? { ...i, ...changeSpeed(i, newSpeed) } : i),
                            }), 'multi:speed', 900)}
                        />
                        <Slider label="Ses seviyesi" value={Math.round((common('volume') ?? 1) * 100)} min={0} max={200} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ volume: v / 100 }, 'volume')} />
                    </Card>
                )}

                {allVideo && (
                    <Card>
                        <div className="flex items-center justify-between pb-1 border-b border-[#383838]">
                            <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5">
                                <Sparkles size={12} /> Ortak Yeşil Ekran (Chroma Key)
                            </div>
                            <Toggle checked={!!common('chromaKey')} onChange={(v) => updAll({ chromaKey: v }, 'chromaKey')} />
                        </div>
                        {!!common('chromaKey') && (
                            <>
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-300">Kaldırılacak Renk</span>
                                    <div className="flex items-center gap-1.5">
                                        {['#00ff00', '#0000ff', '#000000', '#ffffff'].map((c) => (
                                            <button
                                                key={c}
                                                onClick={() => updAll({ chromaColor: c }, 'chromaColor')}
                                                className={`w-4 h-4 rounded-full border cursor-pointer ${common('chromaColor') === c ? 'ring-2 ring-amber-400 border-white' : 'border-slate-600'}`}
                                                style={{ backgroundColor: c }}
                                                title={c}
                                            />
                                        ))}
                                        <ColorInput value={common('chromaColor') || '#00ff00'} onChange={(v) => updAll({ chromaColor: v }, 'chromaColor')} />
                                    </div>
                                </div>
                                <Slider label="Hassasiyet (Tolerans)" value={Math.round((common('chromaSim') ?? 0.28) * 100)} min={5} max={80} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ chromaSim: v / 100 }, 'chromaSim')} />
                                <Slider label="Kenar Yumuşatma" value={Math.round((common('chromaSmooth') ?? 0.10) * 100)} min={0} max={50} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ chromaSmooth: v / 100 }, 'chromaSmooth')} />
                            </>
                        )}
                    </Card>
                )}

                {allImage && (
                    <Card>
                        <div className="text-[11px] text-slate-400 font-bold mb-1">Ortak Görsel Ayarları</div>
                        <Slider label="Genişlik" value={Math.round((common('width') || 0.5) * 100)} min={3} max={150} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ width: v / 100 }, 'width')} />
                        <Slider label="Yatay konum" value={Math.round((common('x') || 0.5) * 100)} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ x: v / 100 }, 'x')} />
                        <Slider label="Dikey konum" value={Math.round((common('y') || 0.5) * 100)} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ y: v / 100 }, 'y')} />
                        <Slider label="Opaklık" value={common('opacity') ?? 100} min={0} max={100} step={1} fmt={(v) => `%${v}`} onChange={(v) => updAll({ opacity: v }, 'opacity')} />
                        <div className="grid grid-cols-3 gap-1 mt-1">
                            {IMAGE_ANIMS.map((a) => (
                                <button key={a.id} onClick={() => updAll({ anim: a.id }, 'anim')}
                                    className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${(common('anim') || 'none') === a.id ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] text-slate-400 border-[#282838] hover:border-slate-600'}`}>{a.name}</button>
                            ))}
                        </div>
                    </Card>
                )}
            </div>
        );
    }

    const item = project.items.find((i) => i.id === selected[0]);
    if (!item) return null;
    const m = mediaMap.get(item.mediaId);
    const id = item.id;
    const upd = (patch, key = Object.keys(patch).join(',')) => apply((p) => patchItem(p, id, patch), `f:${id}:${key}`, 900);
    const limitDur = (d) => {
        const mx = maxSourceEnd(item, m?.duration);
        return clamp(d, MIN_DUR, Math.max(MIN_DUR, mx - item.timelineStart));
    };
    const S = (label, key, min, max, step = 1, fmt = (v) => v, scale = 1) => (
        <Slider label={label} value={+(((item[key] ?? 0) * scale).toFixed(3))} min={min} max={max} step={step} fmt={fmt} onChange={(v) => upd({ [key]: v / scale })} />
    );

    const typeLabel = { video: 'VİDEO', audio: 'SES', text: 'METİN', image: 'GÖRSEL', zoom: 'PIP' }[item.type];

    // Aktif Efektler Listesi
    const activeEffects = [];
    const hasGrading = (item.sharpen > 0) || (item.saturation !== undefined && item.saturation !== 100) || (item.brightness !== undefined && item.brightness !== 0) || (item.contrast !== undefined && item.contrast !== 100) || (item.temperature !== undefined && item.temperature !== 0);
    if (hasGrading) {
        const parts = [];
        if (item.sharpen > 0) parts.push('Netlik %' + item.sharpen);
        if (item.saturation !== undefined && item.saturation !== 100) parts.push('Doygunluk %' + item.saturation);
        activeEffects.push({
            id: 'grading',
            name: 'Renk & Keskinlik (' + (parts.join(', ') || 'Özel') + ')',
            tag: 'Grading',
            patch: { sharpen: 0, saturation: 100, brightness: 0, contrast: 100, temperature: 0 },
            patchKey: 'grading',
        });
    }

    if (item.look && item.look !== 'none') {
        const lk = VIDEO_LOOKS.find((l) => l.id === item.look);
        activeEffects.push({
            id: 'look',
            name: `Filtre: ${lk?.name || item.look}`,
            tag: 'Renk',
            patch: { look: 'none' },
            patchKey: 'look',
        });
    }
    if ((item.shake || 0) > 0) {
        activeEffects.push({
            id: 'shake',
            name: `Kamera Sarsıntısı (%${Math.round(item.shake * 100)})`,
            tag: 'Sarsıntı',
            patch: { shake: 0 },
            patchKey: 'shake',
        });
    }
    if ((item.flash || 0) > 0) {
        activeEffects.push({
            id: 'flash',
            name: `Flash Parlama (%${Math.round(item.flash * 100)})`,
            tag: 'Parlama',
            patch: { flash: 0 },
            patchKey: 'flash',
        });
    }
    if (item.speed && item.speed !== 1) {
        activeEffects.push({
            id: 'speed',
            name: `Hız: ${item.speed}x`,
            tag: 'Hız',
            isSpeed: true,
        });
    }
    if ((item.fadeIn || 0) > 0 || (item.fadeOut || 0) > 0) {
        const parts = [];
        if ((item.fadeIn || 0) > 0) parts.push(`Giriş ${item.fadeIn}s`);
        if ((item.fadeOut || 0) > 0) parts.push(`Çıkış ${item.fadeOut}s`);
        activeEffects.push({
            id: 'fade',
            name: `Solma (${parts.join(', ')})`,
            tag: 'Fade',
            patch: { fadeIn: 0, fadeOut: 0 },
            patchKey: 'fade',
        });
    }
    if (item.chromaKey) {
        const colors = (item.chromaColors && item.chromaColors.length)
            ? item.chromaColors
            : (item.chromaColor ? [item.chromaColor] : ['#00ff00']);
        activeEffects.push({
            id: 'chroma',
            name: `Arka Plan Silme (${colors.length} Renk)`,
            tag: 'Chroma',
            patch: { chromaKey: false },
            patchKey: 'chromaKey',
        });
    }
    if (item.type === 'video' && ((item.videoScale !== undefined && item.videoScale !== 1) || (item.videoX !== undefined && item.videoX !== 0.5) || (item.videoY !== undefined && item.videoY !== 0.5) || (item.videoRot !== undefined && item.videoRot !== 0))) {
        activeEffects.push({
            id: 'transform',
            name: `Dönüştürme (Ölçek %${Math.round((item.videoScale ?? 1) * 100)}${item.videoRot ? `, ${item.videoRot}°` : ''})`,
            tag: 'Boyut',
            patch: { videoScale: 1.0, videoX: 0.5, videoY: 0.5, videoRot: 0 },
            patchKey: 'transform',
        });
    }
    if (item.anim && item.anim !== 'none') {
        activeEffects.push({
            id: 'anim',
            name: `Giriş Animasyonu (${item.anim})`,
            tag: 'Animasyon',
            patch: { anim: 'none' },
            patchKey: 'anim',
        });
    }

    return (
        <div className="flex flex-col gap-3 text-xs">
            <Card>
                <div className="font-bold text-[#00c7d4] flex items-center justify-between gap-2">
                    <span className="truncate">{item.type === 'text' ? item.text.split('\n')[0] : item.name}</span>
                    <span className="text-[10px] bg-[#222534] px-2 py-0.5 rounded text-slate-300 shrink-0 font-medium">{typeLabel}</span>
                </div>
                {m?.missing && <div className="text-[11px] text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded p-2">Dosya bulunamadı: {m.path}</div>}
                <div className="grid grid-cols-2 gap-2">
                    <Field label="Başlangıç (sn)"><NumInput value={item.timelineStart} min={0} onChange={(v) => upd({ timelineStart: v })} suffix="sn" /></Field>
                    <Field label="Süre (sn)"><NumInput value={item.duration} min={MIN_DUR} onChange={(v) => upd({ duration: limitDur(v) })} suffix="sn" /></Field>
                </div>
                <div className="text-[10px] text-slate-500">Bitiş: {fmtTime(itemEnd(item))}{item.sourceStart !== undefined && <> · Kaynak: {fmtTime(item.sourceStart)}–{fmtTime(item.sourceStart + item.duration * (item.speed || 1))}</>}</div>
                <div className="flex gap-2">
                    <Btn onClick={onDuplicate}><Copy size={12} /> Çoğalt</Btn>
                    <Btn tone="rose" onClick={() => onDelete(false)}><Trash2 size={12} /> Sil</Btn>
                </div>
            </Card>

            {/* Uygulanan Efektler Özeti & Hızlı Kaldırma */}
            {activeEffects.length > 0 && (
                <Card className="border-[#00c7d4]/35 bg-[#121620]">
                    <div className="flex items-center justify-between pb-1 border-b border-[#202738]">
                        <div className="text-[11px] text-[#00c7d4] font-bold flex items-center gap-1.5">
                            <Sparkles size={13} className="text-[#00c7d4]" />
                            <span>Uygulanan Efektler</span>
                            <span className="text-[9px] bg-[#00c7d4]/20 text-[#00c7d4] px-1.5 py-0.2 rounded-full font-mono">{activeEffects.length}</span>
                        </div>
                        {activeEffects.length >= 2 && (
                            <button
                                onClick={() => {
                                    let resetPatch = {};
                                    for (const ef of activeEffects) {
                                        if (ef.patch) Object.assign(resetPatch, ef.patch);
                                    }
                                    if (item.speed && item.speed !== 1) {
                                        Object.assign(resetPatch, changeSpeed(item, 1));
                                    }
                                    upd(resetPatch, 'resetAllEffects');
                                }}
                                className="text-[10px] text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                                title="Klipteki tüm efektleri kaldır"
                            >
                                Tümünü Kaldır
                            </button>
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        {activeEffects.map((ef) => (
                            <div key={ef.id} className="flex items-center justify-between bg-[#171c26] border border-[#232b3c] px-2.5 py-1.5 rounded-lg text-[11px]">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[9px] font-semibold bg-[#222a3d] text-slate-300 px-1.5 py-0.5 rounded border border-[#2f3a52] shrink-0">{ef.tag}</span>
                                    <span className="text-slate-200 font-medium truncate">{ef.name}</span>
                                </div>
                                <button
                                    onClick={() => {
                                        if (ef.isSpeed) {
                                            upd(changeSpeed(item, 1), 'speed');
                                        } else if (ef.patch) {
                                            upd(ef.patch, ef.patchKey);
                                        }
                                    }}
                                    className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 border border-transparent hover:border-rose-500/30 px-1.5 py-0.5 rounded cursor-pointer transition shrink-0 ml-2"
                                    title="Bu efekti kaldır"
                                >
                                    <X size={11} />
                                    <span>Kaldır</span>
                                </button>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {(item.type === 'video' || item.type === 'audio') && (
                <Card>
                    <SpeedEditor
                        speed={item.speed || 1}
                        onChange={(newSpeed) => upd(changeSpeed(item, newSpeed), 'speed')}
                    />
                    {item.type === 'video' && (!m?.hasAudio) ? (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5"><Volume2 size={12} /> Bu klibin ses kanalı yok.</div>
                    ) : (
                        <>
                            {S('Ses seviyesi', 'volume', 0, 200, 1, (v) => `%${v}`, 100)}
                            {(item.volume ?? 1) > 1 && <div className="text-[10px] text-slate-300/80">Önizleme %100'de sınırlanır; %100 üstü export'ta uygulanır.</div>}
                            {item.type === 'video' && m?.hasAudio && onDetachAudio && (item.volume ?? 1) > 0 && (
                                <button
                                    type="button"
                                    onClick={onDetachAudio}
                                    className="w-full mt-2.5 flex items-center justify-center gap-1.5 bg-[#1e1730] hover:bg-[#2c2047] border border-[#5b2b8e] hover:border-[#8b5cf6] text-[#e9d5ff] text-[11px] font-bold py-1.5 px-2 rounded-lg cursor-pointer transition shadow-sm"
                                    title="Videonun sesini bağımsız bir ses katmanına ayırır"
                                >
                                    <Volume2 size={12} className="text-[#c084fc]" />
                                    <span>Sesi Videodan Ayır</span>
                                </button>
                            )}
                        </>
                    )}
                </Card>
            )}
            {item.type === 'video' && (
                <Card>
                    <div className="flex items-center justify-between pb-1 border-b border-[#252836]">
                        <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5">
                            <Move size={12} /> Dönüştürme & Boyut (Transform)
                        </div>
                        <button
                            onClick={() => upd({ videoScale: 1.0, videoX: 0.5, videoY: 0.5, videoRot: 0 }, 'transform')}
                            className="text-[10px] text-slate-400 hover:text-slate-300 cursor-pointer"
                            title="Varsayılan boyuta döndür"
                        >
                            Sıfırla
                        </button>
                    </div>
                    <Slider
                        label="Ölçek (Büyüt / Küçült)"
                        value={Math.round((item.videoScale ?? 1.0) * 100)}
                        min={10} max={300} step={1}
                        fmt={(v) => `%${v}`}
                        onChange={(v) => upd({ videoScale: v / 100 }, 'videoScale')}
                    />
                    <Slider
                        label="Yatay Konum (X)"
                        value={Math.round((item.videoX ?? 0.5) * 100)}
                        min={-50} max={150} step={1}
                        fmt={(v) => `%${v}`}
                        onChange={(v) => upd({ videoX: v / 100 }, 'videoX')}
                    />
                    <Slider
                        label="Dikey Konum (Y)"
                        value={Math.round((item.videoY ?? 0.5) * 100)}
                        min={-50} max={150} step={1}
                        fmt={(v) => `%${v}`}
                        onChange={(v) => upd({ videoY: v / 100 }, 'videoY')}
                    />
                    <Slider
                        label="Döndürme"
                        value={item.videoRot ?? 0}
                        min={-180} max={180} step={1}
                        fmt={(v) => `${v}°`}
                        onChange={(v) => upd({ videoRot: v }, 'videoRot')}
                    />
                </Card>
            )}

            {/* RENKLİ FİLTRE (LOOK) SEÇİCİ */}
            {item.type === 'video' && (
                <Card>
                    <div className="flex items-center justify-between pb-1 border-b border-[#252836]">
                        <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5">
                            <Sparkles size={12} /> Renk Filtresi (Look)
                        </div>
                        {item.look && item.look !== 'none' && (
                            <button
                                onClick={() => upd({ look: 'none' }, 'look')}
                                className="text-[10px] text-slate-400 hover:text-rose-400 cursor-pointer"
                                title="Filtreyi kaldır"
                            >
                                Sıfırla
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-4 gap-1 mt-1">
                        {VIDEO_LOOKS.map((lk) => (
                            <button
                                key={lk.id}
                                onClick={() => upd({ look: lk.id }, 'look')}
                                className={`py-1 px-0.5 rounded border text-[10px] font-semibold cursor-pointer transition truncate ${
                                    (item.look || 'none') === lk.id
                                        ? 'bg-[#1c162e] border-[#6d28d9] text-[#e9d5ff]'
                                        : 'bg-[#13111b] border-[#211d2d] text-slate-400 hover:border-[#38314e] hover:text-slate-200'
                                }`}
                            >
                                {lk.name}
                            </button>
                        ))}
                    </div>
                </Card>
            )}

            {/* RENK & KESKİNLİK DERECELENDİRME (COLOR GRADING) */}
            {item.type === 'video' && <ColorGradingCard item={item} upd={upd} />}

            {/* KAMERA EFEKTLERİ: SARSINTILAR + FLASH */}
            {item.type === 'video' && (
                <Card>
                    <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5 pb-1 border-b border-[#252836]">
                        <Move size={12} /> Kamera Efektleri
                    </div>
                    <Slider
                        label="Kamera Sarsıntısı"
                        value={Math.round((item.shake || 0) * 100)}
                        min={0} max={100} step={1}
                        fmt={(v) => `%${v}`}
                        onChange={(v) => upd({ shake: v / 100 }, 'shake')}
                    />
                    <div className="text-[10px] text-slate-500 -mt-1">0 = Yok · 100 = Maksimum sarsıntı</div>
                    <Slider
                        label="Flash Parlama (Vuruş Anı)"
                        value={Math.round((item.flash || 0) * 100)}
                        min={0} max={100} step={1}
                        fmt={(v) => `%${v}`}
                        onChange={(v) => upd({ flash: v / 100 }, 'flash')}
                    />
                    <div className="text-[10px] text-slate-500 -mt-1">0 = Yok · 100 = Beyaz flaş</div>
                </Card>
            )}

            {(item.type === 'video' || item.type === 'audio') && (
                <Card>
                    <div className="flex items-center justify-between pb-1 border-b border-[#383838]">
                        <div className="text-[11px] text-slate-200 font-bold flex items-center gap-1.5">
                            <Moon size={12} /> Kararma & Solma (Fade)
                        </div>
                        {((item.fadeIn || 0) > 0 || (item.fadeOut || 0) > 0) && (
                            <button
                                onClick={() => upd({ fadeIn: 0, fadeOut: 0 })}
                                className="text-[10px] text-slate-400 hover:text-rose-400 cursor-pointer"
                                title="Efektleri sıfırla"
                            >
                                Sıfırla
                            </button>
                        )}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight">
                        {item.type === 'video'
                            ? 'Solarak başlat: klip siyahtan açılır · Solarak bitir: klip karararak ve sesi kısılarak biter.'
                            : 'Solarak başlat: ses yükselerek girer · Solarak bitir: ses kısılarak biter.'}
                    </div>

                    {!(item.fadeOut > 0) && (
                        <button
                            onClick={() => upd({ fadeOut: 1.0 }, 'fadeOut')}
                            className="w-full flex items-center justify-center gap-1.5 bg-[#1a1b24] hover:bg-[#242634] border border-[#2d3042] text-slate-200 text-[11px] font-bold py-1.5 rounded-lg cursor-pointer transition shadow-sm"
                        >
                            <Moon size={12} /> 1 sn Solarak Bitir Ekle
                        </button>
                    )}

                    <div>
                        <div className="flex justify-between items-center mb-0.5">
                            <span className="text-[11px] text-slate-300">Solarak Başlat (Fade In)</span>
                            <span className="text-[11px] text-slate-200 font-bold">{(item.fadeIn || 0) > 0 ? `${(item.fadeIn || 0).toFixed(1)} sn` : 'Yok'}</span>
                        </div>
                        <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, Math.min(10, (item.duration || 4) / 2))}
                            step={0.1}
                            value={item.fadeIn || 0}
                            onChange={(e) => upd({ fadeIn: parseFloat(e.target.value) || 0 }, 'fadeIn')}
                            className="w-full accent-slate-200 h-1.5 bg-[#252530] rounded-lg cursor-pointer"
                        />
                        <div className="grid grid-cols-5 gap-1 mt-1">
                            {[0, 0.5, 1.0, 1.5, 2.0].map((sec) => (
                                <button
                                    key={sec}
                                    onClick={() => upd({ fadeIn: sec }, 'fadeIn')}
                                    className={`py-0.5 rounded text-[10px] font-medium border cursor-pointer ${
                                        Math.abs((item.fadeIn || 0) - sec) < 0.05
                                            ? 'bg-white text-black font-bold border-white font-bold'
                                            : 'bg-[#181822] text-slate-400 border-[#282835] hover:border-slate-500'
                                    }`}
                                >
                                    {sec === 0 ? 'Yok' : `${sec}s`}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-0.5">
                            <span className="text-[11px] text-slate-300">Solarak Bitir (Fade Out)</span>
                            <span className="text-[11px] text-slate-200 font-bold">{(item.fadeOut || 0) > 0 ? `${(item.fadeOut || 0).toFixed(1)} sn` : 'Yok'}</span>
                        </div>
                        <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, Math.min(10, (item.duration || 4) / 2))}
                            step={0.1}
                            value={item.fadeOut || 0}
                            onChange={(e) => upd({ fadeOut: parseFloat(e.target.value) || 0 }, 'fadeOut')}
                            className="w-full accent-slate-200 h-1.5 bg-[#252530] rounded-lg cursor-pointer"
                        />
                        <div className="grid grid-cols-5 gap-1 mt-1">
                            {[0, 0.5, 1.0, 1.5, 2.0].map((sec) => (
                                <button
                                    key={sec}
                                    onClick={() => upd({ fadeOut: sec }, 'fadeOut')}
                                    className={`py-0.5 rounded text-[10px] font-medium border cursor-pointer ${
                                        Math.abs((item.fadeOut || 0) - sec) < 0.05
                                            ? 'bg-white text-black font-bold border-white font-bold'
                                            : 'bg-[#181822] text-slate-400 border-[#282835] hover:border-slate-500'
                                    }`}
                                >
                                    {sec === 0 ? 'Yok' : `${sec}s`}
                                </button>
                            ))}
                        </div>
                    </div>
                </Card>
            )}

            {(item.type === 'video' || item.type === 'image') && (() => {
                const colors = (item.chromaColors && item.chromaColors.length)
                    ? item.chromaColors
                    : (item.chromaColor ? [item.chromaColor] : ['#00ff00']);

                const addChromaColor = (col) => {
                    if (!col) return;
                    const c = col.toLowerCase();
                    if (!colors.includes(c)) {
                        const next = [...colors, c];
                        upd({ chromaColors: next, chromaColor: next[0] }, 'chromaColors');
                    }
                };

                const removeChromaColor = (col) => {
                    const next = colors.filter((c) => c !== col);
                    if (!next.length) {
                        upd({ chromaKey: false, chromaColors: ['#00ff00'], chromaColor: '#00ff00' }, 'chromaColors');
                    } else {
                        upd({ chromaColors: next, chromaColor: next[0] }, 'chromaColors');
                    }
                };

                return (
                    <Card>
                        <div className="flex items-center justify-between pb-1 border-b border-[#252836]">
                            <div className="text-[11px] text-[#00c7d4] font-bold flex items-center gap-1.5">
                                <Sparkles size={12} /> Yeşil Ekran / Arka Plan Sil (Chroma Key)
                            </div>
                            <Toggle checked={!!item.chromaKey} onChange={(v) => {
                                if (v && !item.chromaColors?.length) {
                                    upd({ chromaKey: true, chromaColors: [item.chromaColor || '#00ff00'] }, 'chromaKey');
                                } else {
                                    upd({ chromaKey: v }, 'chromaKey');
                                }
                            }} />
                        </div>
                        {item.chromaKey && (
                            <>
                                <div className="text-[10px] text-slate-400 leading-tight">
                                    Yeşil, siyah, beyaz veya seçtiğin birden fazla rengi aynı görsel/videoda aynı anda şeffaf yapar.
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[10px] font-semibold text-slate-400">Kaldırılan Renkler ({colors.length})</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {colors.map((c) => (
                                            <div
                                                key={c}
                                                className="flex items-center gap-1.5 bg-[#171924] border border-[#2c3046] px-2 py-1 rounded-md text-[11px]"
                                            >
                                                <span
                                                    className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0 shadow-inner"
                                                    style={{ backgroundColor: c }}
                                                />
                                                <span className="font-mono text-slate-200 uppercase text-[10px]">{c}</span>
                                                <button
                                                    onClick={() => removeChromaColor(c)}
                                                    className="text-slate-400 hover:text-rose-400 p-0.5 rounded cursor-pointer ml-0.5"
                                                    title={`${c} rengini kaldırma listesinden çıkar`}
                                                >
                                                    <X size={10} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                    <span className="text-[10px] text-slate-400">Hızlı Ekle:</span>
                                    <div className="flex items-center gap-1.5">
                                        {[
                                            { c: '#00ff00', label: 'Yeşil' },
                                            { c: '#000000', label: 'Siyah' },
                                            { c: '#ffffff', label: 'Beyaz' },
                                            { c: '#0000ff', label: 'Mavi' },
                                        ].map(({ c, label }) => {
                                            const isActive = colors.includes(c);
                                            return (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => isActive ? removeChromaColor(c) : addChromaColor(c)}
                                                    className={`px-2 py-0.5 rounded text-[10px] font-medium border flex items-center gap-1 cursor-pointer transition ${
                                                        isActive
                                                            ? 'bg-[#00c7d4]/20 border-[#00c7d4] text-[#00c7d4]'
                                                            : 'bg-[#181a26] border-[#292c3f] text-slate-300 hover:border-slate-500'
                                                    }`}
                                                    title={`${label} (${c}) ${isActive ? 'kaldır' : 'ekle'}`}
                                                >
                                                    <span className="w-2.5 h-2.5 rounded-sm border border-white/20" style={{ backgroundColor: c }} />
                                                    <span>{label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between bg-[#161824] p-1.5 rounded-lg border border-[#25283c]">
                                    <span className="text-[10px] text-slate-300">Özel Renk Seç & Ekle</span>
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="color"
                                            defaultValue="#ff00ff"
                                            id={`custom-chroma-${item.id}`}
                                            className="w-6 h-6 p-0 bg-transparent border-0 cursor-pointer"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const el = document.getElementById(`custom-chroma-${item.id}`);
                                                if (el) addChromaColor(el.value);
                                            }}
                                            className="flex items-center gap-1 text-[10px] bg-[#00c7d4]/15 hover:bg-[#00c7d4]/25 border border-[#00c7d4]/40 text-[#00c7d4] font-semibold px-2 py-1 rounded cursor-pointer transition"
                                        >
                                            <Plus size={10} /> Renk Ekle
                                        </button>
                                    </div>
                                </div>

                                {S('Hassasiyet (Tolerans)', 'chromaSim', 5, 80, 1, (v) => `%${v}`, 100)}
                                {S('Kenar Yumuşatma', 'chromaSmooth', 0, 50, 1, (v) => `%${v}`, 100)}
                            </>
                        )}
                    </Card>
                );
            })()}

            {item.type === 'zoom' && (
                <Card>
                    <div className="text-[11px] text-slate-400">Kaynak monitöründe <b className="text-[#c4b5fd]">kesikli kutu</b> ile büyütülecek bölgeyi, çıktı monitöründe PIP penceresini sürükle.</div>
                    <Slider label="PIP genişliği" value={Math.round(item.outBox.w * 100)} min={8} max={100} onChange={(v) => upd({ outBox: { ...item.outBox, w: v / 100 } }, 'outw')} fmt={(v) => `%${v}`} />
                    <Slider label="PIP yatay konum" value={Math.round(item.outBox.x * 100)} min={0} max={100} onChange={(v) => upd({ outBox: { ...item.outBox, x: v / 100 } }, 'outx')} fmt={(v) => `%${v}`} />
                    <Slider label="PIP dikey konum" value={Math.round(item.outBox.y * 100)} min={0} max={100} onChange={(v) => upd({ outBox: { ...item.outBox, y: v / 100 } }, 'outy')} fmt={(v) => `%${v}`} />
                    <div className="flex items-center justify-between"><span className="text-slate-300">Çerçeve rengi</span><ColorInput value={item.borderColor} onChange={(v) => upd({ borderColor: v })} /></div>
                    {S('Çerçeve kalınlığı', 'borderWidth', 0, 24, 1, (v) => `${v}px`)}
                    <div className="flex items-center justify-between pt-2 border-t border-[#383838]">
                        <span className="text-[11px] text-[#00c7d4] font-bold flex items-center gap-1.5"><Sparkles size={12} /> Yeşil Ekran / Arka Plan Sil</span>
                        <Toggle checked={!!item.chromaKey} onChange={(v) => {
                            if (v && !item.chromaColors?.length) {
                                upd({ chromaKey: true, chromaColors: [item.chromaColor || '#00ff00'] }, 'chromaKey');
                            } else {
                                upd({ chromaKey: v }, 'chromaKey');
                            }
                        }} />
                    </div>
                    {item.chromaKey && (() => {
                        const pipColors = (item.chromaColors && item.chromaColors.length)
                            ? item.chromaColors
                            : (item.chromaColor ? [item.chromaColor] : ['#00ff00']);

                        const addPipColor = (col) => {
                            if (!col) return;
                            const c = col.toLowerCase();
                            if (!pipColors.includes(c)) {
                                const next = [...pipColors, c];
                                upd({ chromaColors: next, chromaColor: next[0] }, 'chromaColors');
                            }
                        };

                        const removePipColor = (col) => {
                            const next = pipColors.filter((c) => c !== col);
                            if (!next.length) {
                                upd({ chromaKey: false, chromaColors: ['#00ff00'], chromaColor: '#00ff00' }, 'chromaColors');
                            } else {
                                upd({ chromaColors: next, chromaColor: next[0] }, 'chromaColors');
                            }
                        };

                        return (
                            <>
                                <div className="flex flex-wrap gap-1.5">
                                    {pipColors.map((c) => (
                                        <div key={c} className="flex items-center gap-1.5 bg-[#171924] border border-[#2c3046] px-2 py-0.5 rounded text-[11px]">
                                            <span className="w-3 h-3 rounded-sm border border-white/30 shrink-0" style={{ backgroundColor: c }} />
                                            <span className="font-mono text-slate-200 uppercase text-[10px]">{c}</span>
                                            <button onClick={() => removePipColor(c)} className="text-slate-400 hover:text-rose-400 cursor-pointer ml-0.5"><X size={10} /></button>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex items-center justify-between pt-1">
                                    <span className="text-[10px] text-slate-400">Hızlı Ekle:</span>
                                    <div className="flex items-center gap-1.5">
                                        {['#00ff00', '#000000', '#ffffff', '#0000ff'].map((c) => (
                                            <button
                                                key={c}
                                                type="button"
                                                onClick={() => pipColors.includes(c) ? removePipColor(c) : addPipColor(c)}
                                                className={`w-4 h-4 rounded-full border cursor-pointer ${pipColors.includes(c) ? 'ring-2 ring-[#00c7d4] border-white' : 'border-slate-600'}`}
                                                style={{ backgroundColor: c }}
                                                title={c}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-300">Özel Renk Ekle</span>
                                    <div className="flex items-center gap-1.5">
                                        <input type="color" defaultValue="#ff00ff" id={`pip-chroma-${item.id}`} className="w-5 h-5 p-0 bg-transparent border-0 cursor-pointer" />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const el = document.getElementById(`pip-chroma-${item.id}`);
                                                if (el) addPipColor(el.value);
                                            }}
                                            className="text-[10px] bg-[#00c7d4]/15 hover:bg-[#00c7d4]/25 border border-[#00c7d4]/40 text-[#00c7d4] px-1.5 py-0.5 rounded cursor-pointer"
                                        >
                                            + Ekle
                                        </button>
                                    </div>
                                </div>
                                {S('Hassasiyet', 'chromaSim', 5, 80, 1, (v) => `%${v}`, 100)}
                                {S('Kenar Yumuşatma', 'chromaSmooth', 0, 50, 1, (v) => `%${v}`, 100)}
                            </>
                        );
                    })()}
                </Card>
            )}

            {item.type === 'text' && (
                <>
                    <Card>
                        <div className="flex justify-between items-center">
                            <span className="text-slate-400 text-[11px]">Metin</span>
                            <div className="flex gap-1">
                                <button onClick={() => upd({ bold: !item.bold })} className={`p-1 rounded border cursor-pointer ${item.bold ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] border-slate-700'}`}><Bold size={12} /></button>
                                <button onClick={() => upd({ italic: !item.italic })} className={`p-1 rounded border cursor-pointer ${item.italic ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] border-slate-700'}`}><Italic size={12} /></button>
                            </div>
                        </div>
                        <textarea
                            rows={2} value={item.text} onChange={(e) => upd({ text: e.target.value }, 'text')}
                            className="w-full bg-[#1e1e1e] border border-slate-700 focus:border-slate-400 outline-none rounded px-2.5 py-1.5 text-white resize-none"
                        />
                        <div className="grid grid-cols-4 gap-1">
                            {TEXT_PRESETS.map((p) => (
                                <button key={p.name} onClick={() => upd(p.patch, 'preset')} className="py-1 rounded border border-slate-700 bg-[#1e1e1e] hover:border-slate-400 text-[10px] font-bold text-slate-300 cursor-pointer">{p.name}</button>
                            ))}
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-300">
                                <span>Yazı Fontu</span>
                                <div className="flex items-center gap-1.5">
                                    <label title="Bilgisayarından font dosyası (.ttf, .otf, .woff2) yükle" className="flex items-center gap-1 text-[10px] bg-[#1a1b24] hover:bg-[#242634] border border-[#2d3042] text-slate-300 px-2 py-0.5 rounded cursor-pointer transition">
                                        <Upload size={10} /> Font Yükle
                                        <input
                                            type="file"
                                            accept=".ttf,.otf,.woff,.woff2"
                                            className="hidden"
                                            onChange={async (e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                    const fontVal = await loadFontFromFile(file);
                                                    upd({ fontFamily: fontVal }, 'fontFamily');
                                                    if (window.__player) window.__player.invalidate();
                                                }
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        title="Google Fonts veya Windows fontu adı yazarak ekle"
                                        onClick={() => {
                                            const name = prompt('Eklemek istediğin font adını yaz (Örn: Montserrat, Anton, Cinzel, Bahnschrift):');
                                            if (name && name.trim()) {
                                                const fontVal = loadGoogleFont(name.trim());
                                                if (fontVal) {
                                                    upd({ fontFamily: fontVal }, 'fontFamily');
                                                    if (window.__player) window.__player.invalidate();
                                                }
                                            }
                                        }}
                                        className="flex items-center gap-1 text-[10px] bg-[#1a1c29] hover:bg-[#252838] border border-[#2e3146] text-slate-300 px-2 py-0.5 rounded cursor-pointer transition"
                                    >
                                        <Plus size={10} /> Font Yaz
                                    </button>
                                </div>
                            </div>
                            <select value={item.fontFamily} onChange={(e) => upd({ fontFamily: e.target.value })} className="w-full bg-[#14151f] border border-[#282b3d] focus:border-slate-400 rounded px-2 py-1.5 text-[11px] text-white outline-none">
                                {getAllFontChoices().map((f) => <option key={f.v} value={f.v}>{f.l}</option>)}
                            </select>
                        </div>
                        {S('Boyut', 'fontSize', 12, 260, 1, (v) => `${v}px`)}
                        {S('Harf aralığı', 'letterSpacing', -4, 30, 0.5, (v) => `${v}px`)}
                        <div className="flex items-center justify-between"><span className="text-slate-300">Yazı rengi</span><ColorInput value={item.color} onChange={(v) => upd({ color: v })} /></div>
                    </Card>
                    <Card>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400 w-16">Kontur</span>
                            <input type="range" min="0" max="16" step="0.5" value={item.strokeWidth} onChange={(e) => upd({ strokeWidth: Number(e.target.value) })} className="accent-slate-200 flex-1" />
                            <ColorInput value={item.strokeColor} onChange={(v) => upd({ strokeColor: v })} />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400 w-16">Gölge</span>
                            <input type="range" min="0" max="60" step="1" value={item.shadowBlur} onChange={(e) => upd({ shadowBlur: Number(e.target.value) })} className="accent-slate-200 flex-1" />
                            <ColorInput value={item.shadowColor} onChange={(v) => upd({ shadowColor: v })} />
                        </div>
                        <Toggle label="Arka plan kutusu" checked={item.hasBg} onChange={(v) => upd({ hasBg: v })} />
                        {item.hasBg && (
                            <>
                                <div className="flex items-center justify-between"><span className="text-slate-300">Kutu rengi</span><ColorInput value={item.bgColor} onChange={(v) => upd({ bgColor: v })} /></div>
                                {S('Kutu opaklığı', 'bgOpacity', 0, 100, 1, (v) => `%${v}`, 100)}
                                {S('İç boşluk', 'bgPadding', 0, 60, 1, (v) => `${v}px`)}
                                {S('Köşe yuvarlaklığı', 'bgRadius', 0, 60, 1, (v) => `${v}px`)}
                            </>
                        )}
                    </Card>
                    <Card>
                        {S('Yatay konum', 'x', 0, 100, 1, (v) => `%${v}`, 100)}
                        {S('Dikey konum', 'y', 0, 100, 1, (v) => `%${v}`, 100)}
                        {S('Döndürme', 'rotation', -180, 180, 1, (v) => `${v}°`)}
                        {S('Opaklık', 'opacity', 0, 100, 1, (v) => `%${v}`)}
                        {S('Solarak Başlat (Fade In)', 'fadeIn', 0, Math.max(0.3, Math.min(5, item.duration / 2)), 0.05, (v) => `${v}sn`)}
                        {S('Solarak Bitir (Fade Out)', 'fadeOut', 0, Math.max(0.3, Math.min(5, item.duration / 2)), 0.05, (v) => `${v}sn`)}
                    </Card>
                    <Card>
                        <div className="text-[11px] text-slate-400 font-bold">Giriş animasyonu</div>
                        <div className="grid grid-cols-3 gap-1">
                            {TEXT_ANIMS.map((a) => (
                                <button key={a.id} onClick={() => upd({ anim: a.id }, 'anim')}
                                    className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${(item.anim || 'none') === a.id ? 'bg-amber-400 text-black border-amber-300' : 'bg-[#1e1e1e] text-slate-400 border-[#282838] hover:border-slate-600'}`}>{a.name}</button>
                            ))}
                        </div>
                        {(item.anim || 'none') !== 'none' && S('Animasyon süresi', 'animDur', 0.1, Math.max(0.3, Math.min(3, item.duration)), 0.05, (v) => `${v}sn`)}
                    </Card>
                </>
            )}

            {item.type === 'image' && (
                <>
                    <ColorGradingCard item={item} upd={upd} />
                <Card>
                    {S('Genişlik', 'width', 3, 150, 1, (v) => `%${v}`, 100)}
                    {S('Yatay konum', 'x', 0, 100, 1, (v) => `%${v}`, 100)}
                    {S('Dikey konum', 'y', 0, 100, 1, (v) => `%${v}`, 100)}
                    {S('Döndürme', 'rotation', -180, 180, 1, (v) => `${v}°`)}
                    {S('Opaklık', 'opacity', 0, 100, 1, (v) => `%${v}`)}
                    {S('Solarak Başlat (Fade In)', 'fadeIn', 0, Math.max(0.3, Math.min(5, item.duration / 2)), 0.05, (v) => `${v}sn`)}
                    {S('Solarak Bitir (Fade Out)', 'fadeOut', 0, Math.max(0.3, Math.min(5, item.duration / 2)), 0.05, (v) => `${v}sn`)}
                    <div className="text-[11px] text-slate-400 font-bold mt-1">Giriş animasyonu</div>
                    <div className="grid grid-cols-3 gap-1">
                        {IMAGE_ANIMS.map((a) => (
                            <button key={a.id} onClick={() => upd({ anim: a.id }, 'anim')}
                                className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${(item.anim || 'none') === a.id ? 'bg-white text-black font-bold border-white' : 'bg-[#1e1e1e] text-slate-400 border-[#282838] hover:border-slate-600'}`}>{a.name}</button>
                        ))}
                    </div>
                    {(item.anim || 'none') !== 'none' && S('Animasyon süresi', 'animDur', 0.1, Math.max(0.3, Math.min(3, item.duration)), 0.05, (v) => `${v}sn`)}
                </Card>
                </>
            )}
        </div>
    );
}
