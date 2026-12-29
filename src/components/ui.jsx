import React, { useState, useRef, useEffect } from 'react';
import { clamp } from '../lib/util.js';

export function NumInput({ value, onChange, min = -Infinity, max = Infinity, step = 0.1, digits = 2, className = '', suffix }) {
    const [txt, setTxt] = useState(null);
    const shown = txt ?? (Number.isFinite(value) ? String(+Number(value).toFixed(digits)) : '');
    return (
        <div className={`relative ${className}`}>
            <input
                type="text" inputMode="decimal" value={shown}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                    const s = e.target.value; setTxt(s);
                    const n = parseFloat(s.replace(',', '.'));
                    if (Number.isFinite(n)) onChange(clamp(n, min, max));
                }}
                onBlur={() => setTxt(null)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
                        setTxt(null);
                        onChange(clamp(+(Number(value) + d).toFixed(6), min, max));
                    }
                }}
                className="w-full bg-[#0e0f14] border border-[#21232d] focus:border-slate-400 outline-none rounded-lg px-2 py-1 text-white text-xs transition placeholder-slate-600"
            />
            {suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 pointer-events-none">{suffix}</span>}
        </div>
    );
}

export function Field({ label, children, className = '' }) {
    return (
        <div className={className}>
            <label className="text-[10px] text-slate-400 block mb-0.5">{label}</label>
            {children}
        </div>
    );
}

export function Slider({ label, value, min, max, step = 1, onChange, fmt = (v) => v, className = '' }) {
    return (
        <div className={className}>
            <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{label}</span>
                <span className="text-slate-200 font-semibold tabular-nums">{fmt(value)}</span>
            </div>
            <input
                type="range" min={min} max={max} step={step} value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                className="accent-slate-200 w-full cursor-pointer opacity-90 hover:opacity-100 transition"
            />
        </div>
    );
}

export function Card({ children, className = '' }) {
    return <div className={`bg-[#121318] p-3 rounded-xl border border-[#1e2029] flex flex-col gap-2.5 ${className}`}>{children}</div>;
}

export function Btn({ children, onClick, disabled, active, tone = 'slate', className = '', title }) {
    const tones = {
        slate: 'bg-[#15161c] hover:bg-[#1e1f26] text-slate-300 border-[#22242e] hover:border-[#2f313d] hover:text-white',
        cyan:  'bg-[#111c22] hover:bg-[#182730] text-[#00c7d4] border-[#1d3542] hover:border-[#264556]',
        amber: 'bg-[#1b1912] hover:bg-[#252217] text-amber-300 border-[#36301d] hover:border-[#474026]',
        rose:  'bg-[#1d1315] hover:bg-[#28181c] text-rose-300 border-[#3a1d23] hover:border-[#4d242c]',
    };
    return (
        <button
            title={title} onClick={onClick} disabled={disabled}
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border font-medium transition select-none
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} ${active ? 'bg-[#252733] border-[#3c4054] text-white shadow-none' : tones[tone]} ${className}`}
        >
            {children}
        </button>
    );
}

export function Toggle({ checked, onChange, label }) {
    return (
        <label className="flex items-center justify-between cursor-pointer text-[11px] text-slate-400 hover:text-slate-200 transition">
            <span>{label}</span>
            <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="accent-slate-300 cursor-pointer" />
        </label>
    );
}

export function ColorInput({ value, onChange }) {
    return <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-6 h-6 p-0 bg-transparent border-0 cursor-pointer rounded overflow-hidden" />;
}

/** Konteynerin içine verilen en-boy oranıyla sığan piksel boyutu */
export function useFit(aspect) {
    const ref = useRef(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const calc = () => {
            const W = el.clientWidth, H = el.clientHeight;
            if (!W || !H) return;
            let w = W, h = W / aspect;
            if (h > H) { h = H; w = H * aspect; }
            setSize({ w: Math.floor(w), h: Math.floor(h) });
        };
        calc();
        const ro = new ResizeObserver(calc);
        ro.observe(el);
        return () => ro.disconnect();
    }, [aspect]);
    return [ref, size];
}

export function Toasts({ items, dismiss }) {
    return (
        <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none">
            {items.map((t) => (
                <div
                    key={t.id} onClick={() => dismiss(t.id)}
                    className={`pointer-events-auto cursor-pointer max-w-sm text-xs px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur
            ${t.type === 'error' ? 'bg-[#221316]/95 border-rose-500/40 text-rose-200' : t.type === 'ok' ? 'bg-[#12221b]/95 border-emerald-500/40 text-emerald-200' : 'bg-[#15161f]/95 border-[#2c2e3e] text-slate-200'}`}
                >
                    {t.msg}
                </div>
            ))}
        </div>
    );
}
