// @ts-nocheck
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function fixAsarPath(p) {
    if (!p || typeof p !== 'string') return p;
    let s = p.trim();
    if (s.startsWith('file://')) {
        try {
            s = decodeURIComponent(s.replace(/^file:\/\/\/?/, ''));
            if (!/^[a-zA-Z]:/.test(s) && /^\/[a-zA-Z]:/.test(s)) {
                s = s.slice(1);
            }
        } catch (_) {}
    }
    s = path.normalize(s);
    if (s.includes('app.asar') && !s.includes('app.asar.unpacked')) {
        const candidate = s.replace('app.asar', 'app.asar.unpacked');
        if (fs.existsSync(candidate)) return candidate;
    }
    return s;
}

// '-' ile başlayan yolların ffmpeg'e seçenek gibi görünmesini engeller
const safeInputPath = (f) => fixAsarPath(/^-/.test(String(f)) ? './' + f : String(f));

const even = (n) => Math.max(2, Math.floor(Number(n || 0) / 2) * 2);
const f4 = (n) => (Number.isFinite(Number(n)) ? Number(Number(n).toFixed(4)).toString() : '0');
const f6 = (n) => (Number.isFinite(Number(n)) ? Number(Number(n).toFixed(6)).toString() : '0');
const hex0x = (c) => {
    if (!c) return '0xffffff';
    const s = String(c).trim();
    if (s.startsWith('#')) return '0x' + s.slice(1);
    if (s.startsWith('0x')) return s;
    return s;
};

function atempoChain(speed) {
    let s = Math.max(0.05, Math.min(100, Number(speed) || 1));
    const parts = [];
    while (s > 2.0 + 1e-9) { parts.push('atempo=2.0'); s /= 2; }
    while (s < 0.5 - 1e-9) { parts.push('atempo=0.5'); s /= 0.5; }
    if (Math.abs(s - 1) > 1e-6) parts.push(`atempo=${s.toFixed(5)}`);
    return parts;
}

/* ------------------------------------------------------------------ yardımcılar */

function collect(ffmpeg, args, { timeoutMs = 60000, binary = false } = {}) {
    return new Promise((resolve) => {
        let ff;
        try { ff = spawn(ffmpeg, args, { windowsHide: true }); }
        catch (e) { resolve({ code: -1, stdout: Buffer.alloc(0), stderr: String(e) }); return; }
        const out = []; let err = '';
        const timer = setTimeout(() => { try { ff.kill('SIGKILL'); } catch (_) { } }, timeoutMs);
        ff.stdout.on('data', (d) => out.push(d));
        ff.stderr.on('data', (d) => { err += d.toString(); if (err.length > 200000) err = err.slice(-100000); });
        ff.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, stdout: Buffer.alloc(0), stderr: String(e) }); });
        ff.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: Buffer.concat(out), stderr: err }); });
    });
}

let _major = null;
async function ffmpegMajor(ffmpeg) {
    if (_major !== null) return _major;
    const r = await collect(ffmpeg, ['-hide_banner', '-version'], { timeoutMs: 10000 });
    const m = r.stdout.toString().match(/ffmpeg version [nN]?(\d+)/);
    _major = m ? parseInt(m[1], 10) : 6;
    return _major;
}

/** ffmpeg -i çıktısını ayrıştırır (ffprobe gerekmez). */
async function probeMedia(ffmpeg, file) {
    file = safeInputPath(file);
    const r = await collect(ffmpeg, ['-hide_banner', '-i', file], { timeoutMs: 30000 });
    const text = r.stderr;
    const info = { duration: 0, width: 0, height: 0, fps: 0, hasVideo: false, hasAudio: false, rotation: 0, ok: false };
    const d = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (d) info.duration = (+d[1]) * 3600 + (+d[2]) * 60 + parseFloat(d[3]);
    for (const line of text.split('\n')) {
        if (/Stream #\d+:\d+.*Video:/.test(line) && !/attached pic/.test(line) && !info.hasVideo) {
            info.hasVideo = true;
            const dim = line.match(/,\s*(\d{2,5})x(\d{2,5})[\s,\[]/);
            if (dim) { info.width = +dim[1]; info.height = +dim[2]; }
            const fps = line.match(/(\d+(?:\.\d+)?)\s*fps/);
            const tbr = line.match(/(\d+(?:\.\d+)?)\s*tbr/);
            info.fps = fps ? parseFloat(fps[1]) : (tbr ? parseFloat(tbr[1]) : 0);
        } else if (/Stream #\d+:\d+.*Audio:/.test(line)) {
            info.hasAudio = true;
        }
    }
    const rot = text.match(/displaymatrix:\s*rotation of\s*(-?[\d.]+)\s*degrees/) || text.match(/rotate\s*:\s*(-?\d+)/);
    if (rot) info.rotation = Math.abs(Math.round(parseFloat(rot[1]))) % 360;
    if (info.rotation === 90 || info.rotation === 270) { const w = info.width; info.width = info.height; info.height = w; }
    info.ok = info.duration > 0 || info.hasVideo || info.hasAudio;
    return info;
}

/** Gerçek PCM ses dalgası; akışlı hesaplanır (bellek şişmez). */
async function extractWaveform(ffmpeg, file, duration) {
    file = fixAsarPath(file);
    const SR = 8000;
    const dur = Math.max(0.1, duration || 1);
    // Yüksek çözünürlüklü dalga: saniyede 100 örnek (her 10ms için 1 nokta)
    // 10 dakikalık videoda bile sadece 60 bin sayı (~240 KB), son derece hafif ve hassas
    const barsPerSec = Math.max(25, Math.min(100, Math.floor(60000 / dur)));
    const bucket = Math.max(1, Math.floor(SR / barsPerSec));
    return new Promise((resolve) => {
        let ff;
        try {
            ff = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostats', '-i', file, '-vn', '-ac', '1', '-ar', String(SR), '-f', 's16le', 'pipe:1'], { windowsHide: true });
        } catch (e) { resolve({ peaks: [], barsPerSec }); return; }
        const peaks = []; let cur = 0, n = 0, carry = null;
        ff.stdout.on('data', (chunk) => {
            let buf = chunk;
            if (carry) { buf = Buffer.concat([carry, chunk]); carry = null; }
            const usable = buf.length - (buf.length % 2);
            if (usable !== buf.length) carry = buf.subarray(usable);
            for (let i = 0; i < usable; i += 2) {
                const v = Math.abs(buf.readInt16LE(i));
                if (v > cur) cur = v;
                if (++n >= bucket) { peaks.push(cur / 32768); cur = 0; n = 0; }
            }
        });
        ff.stderr.on('data', () => { });
        ff.on('error', () => resolve({ peaks: [], barsPerSec }));
        ff.on('close', () => {
            if (n > 0) peaks.push(cur / 32768);
            if (peaks.length < 2) { resolve({ peaks: [], barsPerSec }); return; }
            const sorted = Float32Array.from(peaks).sort();
            const ref = Math.max(0.02, sorted[Math.floor(sorted.length * 0.995)] || 0.02);
            resolve({
                peaks: peaks.map((p) => {
                    const norm = p / ref;
                    // Gerçekçi ses dinamiği: sessiz yerler incecik/düz, konuşma ve vuruşlar belirgin
                    if (norm <= 0.015) return 0;
                    return +Math.min(1, Math.pow(norm, 0.92)).toFixed(4);
                }),
                barsPerSec
            });
        });
    });
}

async function mediaThumb(ffmpeg, file, atSec) {
    file = fixAsarPath(file);
    const r = await collect(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', f4(Math.max(0, atSec || 0)), '-i', file, '-frames:v', '1', '-vf', 'scale=192:-2', '-q:v', '5', '-f', 'mjpeg', 'pipe:1'], { timeoutMs: 20000 });
    if (!r.stdout.length) return null;
    return 'data:image/jpeg;base64,' + r.stdout.toString('base64');
}

const ENCODER_CANDIDATES = [
    { id: 'libx264', label: 'CPU (x264) – en uyumlu' },
    { id: 'h264_nvenc', label: 'NVIDIA NVENC (GPU)' },
    { id: 'h264_qsv', label: 'Intel Quick Sync (GPU)' },
    { id: 'h264_amf', label: 'AMD AMF (GPU)' },
    { id: 'h264_videotoolbox', label: 'Apple VideoToolbox (GPU)' },
];

async function detectEncoders(ffmpeg) {
    const list = await collect(ffmpeg, ['-hide_banner', '-encoders'], { timeoutMs: 15000 });
    const txt = list.stdout.toString() + list.stderr;
    const found = [];
    for (const c of ENCODER_CANDIDATES) {
        if (!txt.includes(c.id)) continue;
        if (c.id === 'libx264') { found.push(c); continue; }
        // gerçekten çalışıyor mu? kısa test kodlaması
        const t = await collect(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:r=30:d=0.3', '-c:v', c.id, '-pix_fmt', 'yuv420p', '-f', 'null', '-'], { timeoutMs: 12000 });
        if (t.code === 0) found.push(c);
    }
    if (!found.find((f) => f.id === 'libx264')) found.unshift(ENCODER_CANDIDATES[0]);
    return found;
}

/* ------------------------------------------------------------------ encoder argümanları */

function encoderArgs(enc, quality, outW, outH, fps) {
    const px = outW * outH;
    const tier = px <= 2.2e6 ? 0 : px <= 3.8e6 ? 1 : 2;
    const caps = { ultra: [50, 85, 150], high: [35, 60, 110], balanced: [20, 38, 70] }[quality] || [35, 60, 110];
    const crf = { ultra: 15, high: 18, balanced: 21 }[quality] ?? 18;
    const maxrate = caps[tier];
    const buf = maxrate * 2;
    const gop = String(Math.max(1, Math.round(fps * 2)));
    const common = ['-g', gop, '-pix_fmt', 'yuv420p'];
    switch (enc) {
        case 'h264_nvenc':
            return ['-c:v', 'h264_nvenc', '-preset', { ultra: 'p6', high: 'p5', balanced: 'p4' }[quality] || 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', String(crf + 2), '-b:v', '0', '-maxrate', `${maxrate}M`, '-bufsize', `${buf}M`, '-profile:v', 'high', ...common];
        case 'h264_qsv':
            return ['-c:v', 'h264_qsv', '-preset', quality === 'balanced' ? 'medium' : 'slower', '-global_quality', String(crf + 2), '-maxrate', `${maxrate}M`, '-bufsize', `${buf}M`, ...common];
        case 'h264_amf':
            return ['-c:v', 'h264_amf', '-quality', quality === 'balanced' ? 'balanced' : 'quality', '-rc', 'cqp', '-qp_i', String(crf + 2), '-qp_p', String(crf + 3), '-qp_b', String(crf + 4), ...common];
        case 'h264_videotoolbox':
            return ['-c:v', 'h264_videotoolbox', '-b:v', `${Math.round(maxrate * 0.6)}M`, '-maxrate', `${maxrate}M`, ...common];
        default:
            return ['-c:v', 'libx264', '-preset', { ultra: 'slow', high: 'medium', balanced: 'fast' }[quality] || 'medium', '-crf', String(crf), '-maxrate', `${maxrate}M`, '-bufsize', `${buf}M`, '-profile:v', 'high', ...common];
    }
}

/* ------------------------------------------------------------------ filtre grafiği */

const AFMT = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';

const LOOKS = {
    cinematic: 'eq=contrast=1.12:saturation=0.82:brightness=-0.04',
    vivid: 'eq=contrast=1.18:saturation=1.45:brightness=0.03',
    warm: 'eq=saturation=1.15:brightness=0.03',
    cold: 'eq=saturation=0.9:brightness=0.02',
    bw: 'hue=s=0,eq=contrast=1.1',
    vintage: 'eq=contrast=0.92:saturation=0.7:gamma=1.05',
    night: 'eq=brightness=-0.12:contrast=1.2:saturation=0.7',
};

function buildColorkeys(s) {
    if (!s || !s.chromaKey) return '';
    const colors = (Array.isArray(s.chromaColors) && s.chromaColors.length)
        ? s.chromaColors
        : [s.chromaColor || '#00ff00'];
    let str = '';
    const sim = s.chromaSim ?? 0.28;
    const smooth = s.chromaSmooth ?? 0.10;
    for (const c of colors) {
        if (!c) continue;
        const hex = c.replace('#', '0x');
        str += `,colorkey=${hex}:${sim}:${smooth}`;
    }
    return str;
}

function buildColorGrading(s) {
    if (!s) return '';
    const filters = [];

    // 1) Keskinleştirme (Unsharp mask)
    const sharpen = Number(s.sharpen) || 0;
    if (sharpen > 0) {
        const la = ((Math.min(100, Math.max(0, sharpen)) / 100) * 1.8).toFixed(2);
        filters.push(`unsharp=5:5:${la}:5:5:0.0`);
    }

    // 2) Kontrast, Parlaklık, Doygunluk (eq)
    const sat = s.saturation !== undefined ? Number(s.saturation) : 100;
    const con = s.contrast !== undefined ? Number(s.contrast) : 100;
    const bri = s.brightness !== undefined ? Number(s.brightness) : 0;

    const hasEq = (sat !== 100) || (con !== 100) || (bri !== 0);
    if (hasEq) {
        const satVal = (Math.max(0, Math.min(300, sat)) / 100).toFixed(2);
        const conVal = (Math.max(10, Math.min(200, con)) / 100).toFixed(2);
        const briVal = ((Math.max(-50, Math.min(50, bri)) / 100) * 0.6).toFixed(2);
        filters.push(`eq=contrast=${conVal}:brightness=${briVal}:saturation=${satVal}`);
    }

    // 3) Renk Sıcaklığı (colorbalance)
    const temp = s.temperature !== undefined ? Number(s.temperature) : 0;
    if (temp !== 0) {
        const tClamped = Math.max(-50, Math.min(50, temp));
        const rs = ((tClamped / 100) * 0.22).toFixed(2);
        const bs = ((-tClamped / 100) * 0.22).toFixed(2);
        filters.push(`colorbalance=rs=${rs}:bs=${bs}`);
    }

    return filters.length ? `,${filters.join(',')}` : '';
}

function lookShakeFlash(s, SW, SH) {
    let extra = '';
    const look = LOOKS[s.look];
    if (look) extra += `,${look}`;
    extra += buildColorGrading(s);
    const k = Math.max(0, Math.min(1, Number(s.shake) || 0));
    if (k >= 0.02) {
        const m = Math.max(4, Math.round(18 * k));
        const w = Math.max(2, SW - m * 2), h = Math.max(2, SH - m * 2);
        extra += `,crop=${w}:${h}:x='${m}+${m}*sin(n*0.85)':y='${m}+${Math.round(m * 0.75)}*cos(n*0.7)',scale=${SW}:${SH}:flags=bilinear,setsar=1`;
    }
    const fl = Math.max(0, Math.min(1, Number(s.flash) || 0));
    if (fl >= 0.02) extra += `,eq=brightness='${f4(0.18 * fl)}*(0.5+0.5*sin(t*18))'`;
    if (s.chromaKey) {
        extra += buildColorkeys(s);
    }
    return extra;
}

function animScale(anim, d) {
    if (anim === 'pop') return `scale=w='iw*(0.25+0.75*min(1,t/${d}))':h='ih*(0.25+0.75*min(1,t/${d}))':eval=frame`;
    if (anim === 'zoomin') return `scale=w='iw*(0.25+0.75*min(1,t/${d}))':h='ih*(0.25+0.75*min(1,t/${d}))':eval=frame`;
    if (anim === 'zoom') return `scale=w='iw*(1.4-0.4*min(1,t/${d}))':h='ih*(1.4-0.4*min(1,t/${d}))':eval=frame`;
    if (anim === 'bounce') return `scale=w='iw*(1+0.12*sin(PI*min(1,t/${d})))':h='ih*(1+0.12*sin(PI*min(1,t/${d})))':eval=frame`;
    if (anim === 'spin') return `scale=w='iw*(0.45+0.55*min(1,t/${d}))':h='ih*(0.45+0.55*min(1,t/${d}))':eval=frame`;
    return null;
}

function overlayPos(l, t0) {
    const x = Math.round(l.x), y = Math.round(l.y);
    const w = Math.round(l.w || 0), h = Math.round(l.h || 0);
    const d = Math.max(0.08, Number(l.animDur) || 0.45);
    const u = `min(1\\,max(0\\,(t-${f4(t0)})/${f4(d)}))`;
    const bx = w ? `${x}+(${w}-w)/2` : String(x);
    const by = h ? `${y}+(${h}-h)/2` : String(y);
    switch (l.anim) {
        case 'slideUp': return { x: bx, y: `${by}+90*pow(1-${u},3)` };
        case 'slideDown': return { x: bx, y: `${by}-90*pow(1-${u},3)` };
        case 'slideLeft': return { x: `${bx}+110*pow(1-${u},3)`, y: by };
        case 'slideRight': return { x: `${bx}-110*pow(1-${u},3)`, y: by };
        case 'shake': return { x: `${bx}+11*(1-${u})*sin(t*62)`, y: `${by}+8*(1-${u})*cos(t*51)` };
        case 'bounce': return { x: bx, y: `${by}-48*sin(PI*${u})*(1-${u}*0.35)` };
        case 'glitch': return { x: `${bx}+14*(1-${u})*sin(t*88)`, y: `${by}+6*(1-${u})*cos(t*121)` };
        case 'pop':
        case 'zoomin':
        case 'zoom':
        case 'spin':
        case 'fade':
            return { x: bx, y: by };
        default:
            return { x, y };
    }
}

function buildPlan(spec, pngPaths = []) {
    const fps = Number(spec.fps) || 30;
    const totalFrames = Math.max(1, Math.round(spec.duration * fps));
    const T = totalFrames / fps;
    const OW = even(spec.outW), OH = even(spec.outH);
    // Kompozisyon tuvali = çıktı çözünürlüğü (gerçek 2K/4K kalite için)
    // srcW/srcH kaynak videonun boyutu ama segment scale'i outW/outH'a yapıyoruz
    const SW = OW, SH = OH;

    const inputs = [];
    const fg = [];
    const nDecoders = (spec.segments || []).length + (spec.audio || []).length;
    const dec = ['-threads', nDecoders > 8 ? '1' : '2'];
    const addInput = (pre, file) => { inputs.push([...pre, '-i', safeInputPath(file)]); return inputs.length - 1; };

    /* 1) PROGRAM: segmentler + boşluk dolguları → tek concat (video+ses birlikte, kayma yok) */
    const segs = (spec.segments || [])
        .map((s) => ({ ...s, f0: Math.round(s.t0 * fps), f1: Math.min(totalFrames, Math.round(s.t1 * fps)) }))
        .filter((s) => s.f1 > s.f0)
        .sort((a, b) => a.f0 - b.f0);
    const parts = [];
    let cursor = 0;
    for (const s of segs) {
        const f0 = Math.max(s.f0, cursor);
        if (s.f1 <= f0) continue;
        if (f0 > cursor) parts.push({ gap: f0 - cursor });
        parts.push({ seg: s, f0, f1: s.f1 });
        cursor = s.f1;
    }
    if (cursor < totalFrames) parts.push({ gap: totalFrames - cursor });

    parts.forEach((p, i) => {
        if (p.gap) {
            const g = p.gap / fps;
            fg.push(`color=c=black:s=${SW}x${SH}:r=${fps}:d=${f6(g)},format=yuv420p,setsar=1[pv${i}]`);
            fg.push(`anullsrc=r=48000:cl=stereo:d=${f6(g)},${AFMT}[pa${i}]`);
            return;
        }
        const s = p.seg;
        const speed = Math.max(0.05, Number(s.speed) || 1);
        const n = p.f1 - p.f0;
        const tlDur = n / fps;
        const srcStart = Math.max(0, s.srcStart + ((p.f0 - s.f0) / fps) * speed);
        const srcDur = tlDur * speed + 0.1;
        const idx = addInput([...dec, '-ss', f4(srcStart), '-t', f4(srcDur)], s.path);
        const fi = Math.min(s.fadeIn || 0, tlDur / 2);
        const fo = Math.min(s.fadeOut || 0, tlDur / 2);
        let vFadeStr = '';
        if (fi > 0.01) vFadeStr += `,fade=t=in:st=0:d=${f4(fi)}`;
        if (fo > 0.01) vFadeStr += `,fade=t=out:st=${f4(tlDur - fo)}:d=${f4(fo)}`;

        const isUpscaled = (SW > 1920 || SH > 1080 || spec.resolution === '2K' || spec.resolution === '4K');
        const upscaleFilter = (isUpscaled && spec.upscaleClarity !== false) ? ',unsharp=5:5:0.65:5:5:0.0' : '';
        const scaleFlags = isUpscaled ? 'lanczos+accurate_rnd' : 'lanczos';

        fg.push(
            `[${idx}:v]setpts=(PTS-STARTPTS)/${f6(speed)},fps=${fps},trim=end_frame=${n},setpts=PTS-STARTPTS,` +
            `scale=${SW}:${SH}:force_original_aspect_ratio=decrease:flags=${scaleFlags},pad=${SW}:${SH}:(ow-iw)/2:(oh-ih)/2:black` +
            `${upscaleFilter}${lookShakeFlash(s, SW, SH)}${vFadeStr},setsar=1,format=yuv420p[pv${i}]`
        );
        const vol = Math.max(0, Number(s.volume ?? 1));
        if (s.hasAudio && vol > 0) {
            const chain = ['asetpts=PTS-STARTPTS', 'aresample=48000', AFMT, ...atempoChain(speed)];
            if (Math.abs(vol - 1) > 1e-3) chain.push(`volume=${f4(vol)}`);
            if (fi > 0.01) chain.push(`afade=t=in:st=0:d=${f4(fi)}`);
            if (fo > 0.01) chain.push(`afade=t=out:st=${f4(tlDur - fo)}:d=${f4(fo)}`);
            chain.push(`apad=whole_dur=${f6(tlDur)}`, `atrim=duration=${f6(tlDur)}`, 'asetpts=PTS-STARTPTS');
            fg.push(`[${idx}:a]${chain.join(',')}[pa${i}]`);
        } else {
            fg.push(`anullsrc=r=48000:cl=stereo:d=${f6(tlDur)},${AFMT}[pa${i}]`);
        }
    });

    if (parts.length === 1) {
        fg.push('[pv0]null[progv]');
        fg.push('[pa0]anull[proga]');
    } else {
        fg.push(`${parts.map((_, i) => `[pv${i}][pa${i}]`).join('')}concat=n=${parts.length}:v=1:a=1[progv][proga]`);
    }

    /* 2) EKSTRA SES KATMANLARI (müzik vb.) */
    const musicLabels = [];
    (spec.audio || []).forEach((a, k) => {
        const t0 = Math.max(0, a.t0);
        if (t0 >= T - 0.02) return;
        const dur = Math.min(a.dur, T - t0);
        if (dur <= 0.02) return;
        const speed = Math.max(0.05, Number(a.speed) || 1);
        const vol = Math.max(0, Number(a.volume ?? 1));
        if (vol <= 0) return;
        const idx = addInput([...dec, '-ss', f4(Math.max(0, a.srcStart || 0)), '-t', f4(dur * speed + 0.1)], a.path);
        const chain = ['asetpts=PTS-STARTPTS', 'aresample=48000', AFMT, ...atempoChain(speed)];
        if (Math.abs(vol - 1) > 1e-3) chain.push(`volume=${f4(vol)}`);
        const fi = Math.min(a.fadeIn || 0, dur / 2), fo = Math.min(a.fadeOut || 0, dur / 2);
        if (fi > 0.01) chain.push(`afade=t=in:st=0:d=${f4(fi)}`);
        if (fo > 0.01) chain.push(`afade=t=out:st=${f4(dur - fo)}:d=${f4(fo)}`);
        chain.push(`apad=whole_dur=${f6(dur)}`, `atrim=duration=${f6(dur)}`, 'asetpts=PTS-STARTPTS');
        if (t0 > 0.001) {
            fg.push(`[${idx}:a]${chain.join(',')}[mu${k}]`);
            fg.push(`anullsrc=r=48000:cl=stereo:d=${f6(t0)},${AFMT}[ms${k}]`);
            fg.push(`[ms${k}][mu${k}]concat=n=2:v=0:a=1[ma${k}]`);
        } else {
            fg.push(`[${idx}:a]${chain.join(',')}[ma${k}]`);
        }
        musicLabels.push(`[ma${k}]`);
    });

    // −14 LUFS (Reels / TikTok / YouTube) tek geçiş loudnorm
    const NORM = spec.normalize ? `,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,${AFMT}` : '';
    if (musicLabels.length) {
        fg.push(`[proga]${musicLabels.join('')}amix=inputs=${musicLabels.length + 1}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.97:level=0,atrim=duration=${f6(T)},asetpts=PTS-STARTPTS${NORM}[aout]`);
    } else {
        fg.push(`[proga]atrim=duration=${f6(T)},asetpts=PTS-STARTPTS${NORM}[aout]`);
    }

    /* 3) KOMPOZİSYON: ops (kadraj) + layers (PIP / PNG yazı-görsel) */
    const ops = spec.ops || [];
    const layers = spec.layers || [];
    const pipCount = layers.filter((l) => l.kind === 'pip').length;
    const consumers = ops.length + pipCount;
    const srcTag = [];
    if (consumers <= 1) {
        srcTag.push('[progv]');
        if (consumers === 0) fg.push('[progv]null[unused]'); // güvenlik
    } else {
        const tags = Array.from({ length: consumers }, (_, i) => `[sv${i}]`);
        fg.push(`[progv]split=${consumers}${tags.join('')}`);
        srcTag.push(...tags);
    }
    let srcCursor = 0;
    const nextSrc = () => srcTag[srcCursor++];

    const crop = (b) => {
        const w = Math.max(2, Math.min(SW, Math.round(b.w * SW)));
        const h = Math.max(2, Math.min(SH, Math.round(b.h * SH)));
        const x = Math.max(0, Math.min(SW - w, Math.round(b.x * SW)));
        const y = Math.max(0, Math.min(SH - h, Math.round(b.y * SH)));
        return `crop=${w}:${h}:${x}:${y}`;
    };

    fg.push(`color=c=black:s=${OW}x${OH}:r=${fps}:d=${f6(T)},format=yuv420p[cv0]`);
    let cv = 0;
    const overlay = (label, x, y, extra = '') => {
        const out = `cv${++cv}`;
        const xs = typeof x === 'number' ? Math.round(x) : x;
        const ys = typeof y === 'number' ? Math.round(y) : y;
        fg.push(`[cv${cv - 1}]${label}overlay=${xs}:${ys}${extra}[${out}]`);
    };

    ops.forEach((op, i) => {
        const s = nextSrc();
        const lab = `op${i}`;
        if (op.kind === 'bg') {
            const D = 8;
            const bw = Math.max(2, Math.ceil(op.dst.w / D)), bh = Math.max(2, Math.ceil(op.dst.h / D));
            const sig = Math.max(0.5, (op.sigma || 0) / D);
            const dim = Math.max(0, Math.min(0.95, op.dim || 0));
            fg.push(
                `${s}${crop(op.src)},scale=${bw}:${bh}:flags=bilinear,gblur=sigma=${f4(sig)}:steps=2,` +
                `scale=${Math.round(op.dst.w)}:${Math.round(op.dst.h)}:flags=bicubic` +
                (dim > 0 ? `,drawbox=x=0:y=0:w=iw:h=ih:color=black@${f4(dim)}:t=fill` : '') + `[${lab}]`
            );
        } else {
            fg.push(`${s}${crop(op.src)},scale=${Math.max(2, Math.round(op.dst.w))}:${Math.max(2, Math.round(op.dst.h))}:flags=lanczos[${lab}]`);
        }
        // dönüştürülmüş oyun katmanı: döndürme + merkezden konumlama ve zaman aralığı
        let extra = '';
        let ox = op.dst.x, oy = op.dst.y;
        if (op.rot) {
            const a = f6((op.rot * Math.PI) / 180);
            fg.push(`[${lab}]format=rgba,rotate=a=${a}:c=none:ow='rotw(${a})':oh='roth(${a})'[${lab}r]`);
            ox = `${f4(op.center.x)}-w/2`; oy = `${f4(op.center.y)}-h/2`;
            extra += ':format=auto';
        }
        const lab2 = op.rot ? `${lab}r` : lab;
        if (op.only) extra += `:enable='between(t,${f4(op.only[0])},${f4(op.only[1])})'`;
        else if (op.skip && op.skip.length) extra += `:enable='not(${op.skip.map((r) => `between(t,${f4(r[0])},${f4(r[1])})`).join('+')})'`;
        overlay(`[${lab2}]`, ox, oy, extra);
    });

    // 1) PIP ve Video katmanlarını doğrudan ekle (sayıları genellikle azdır: 0-2)
    layers.forEach((l, i) => {
        if (l.kind === 'video') {
            const t0 = Math.max(0, Math.round(l.t0 * fps) / fps);
            const t1 = Math.min(T, Math.max(t0 + 1 / fps, Math.round(l.t1 * fps) / fps));
            if (t0 >= T) return;
            const speed = Math.max(0.05, Number(l.speed) || 1);
            const dur = t1 - t0;
            const srcStart = Math.max(0, Number(l.srcStart) || 0);
            const idx = addInput([...dec, '-ss', f4(srcStart), '-t', f4(dur * speed + 0.1)], l.path);
            const labV = `ovv${i}`;
            const fi = Math.min(l.fadeIn || 0, dur / 2);
            const fo = Math.min(l.fadeOut || 0, dur / 2);
            const isOvUpscaled = (l.w > 1920 || l.h > 1080 || spec.resolution === '2K' || spec.resolution === '4K');
            const ovScaleFlags = isOvUpscaled ? 'lanczos+accurate_rnd' : 'lanczos';
            let chain = `[${idx}:v]setpts=(PTS-STARTPTS)/${f6(speed)},fps=${fps},trim=duration=${f6(dur)},setpts=PTS-STARTPTS,scale=${even(l.w)}:${even(l.h)}:flags=${ovScaleFlags},setsar=1,format=rgba`;
            if (fi > 0.01) chain += `,fade=t=in:st=0:d=${f4(fi)}:alpha=1`;
            if (fo > 0.01) chain += `,fade=t=out:st=${f4(dur - fo)}:d=${f4(fo)}:alpha=1`;
            if (l.look && LOOKS[l.look]) chain += `,${LOOKS[l.look]}`;
            chain += buildColorGrading(l);
            if (l.chromaKey) chain += buildColorkeys(l);
            if (l.rot) chain += `,rotate=${f4(l.rot * Math.PI / 180)}:ow='rotw(iw)':oh='roth(ih)':c=black@0`;
            chain += `,setpts=PTS-STARTPTS+${f6(t0)}/TB`;
            chain += `[${labV}]`;
            fg.push(chain);
            overlay(`[${labV}]`, l.x, l.y, `:enable='between(t,${f4(t0)},${f4(t1)})':eof_action=pass:format=auto`);
            return;
        }
        if (l.kind === 'pip') {
            const t0 = Math.max(0, Math.round(l.t0 * fps) / fps);
            const t1 = Math.min(T, Math.max(t0 + 1 / fps, Math.round(l.t1 * fps) / fps));
            if (t0 >= T) return;
            const s = nextSrc();
            const pw = Math.max(2, Math.round(l.dst.w)), ph = Math.max(2, Math.round(l.dst.h));
            const bw = Math.max(0, Math.round(l.border?.w || 0));
            const lab = `pip${i}`;
            fg.push(
                `${s}${crop(l.src)},scale=${pw}:${ph}:flags=lanczos` +
                (bw > 0 ? `,drawbox=x=0:y=0:w=iw:h=ih:color=${hex0x(l.border?.color)}:t=${bw}` : '') +
                buildColorkeys(l) + `[${lab}]`
            );
            overlay(`[${lab}]`, l.dst.x, l.dst.y, `:enable='between(t,${f4(t0)},${f4(t1)})'`);
            return;
        }
    });

    // 2) Grafik ve Metin Katmanları (PNG & PNGSeq): Bellek patlamasını (OOM) engellemek için
    // çakışmayan katmanları tek bir parçalı kanalda (overlay track) birleştiriyoruz
    const graphicSlices = [];
    let pngIdx = 0;
    layers.forEach((l) => {
        const t0 = Math.max(0, Math.round(l.t0 * fps) / fps);
        const t1 = Math.min(T, Math.max(t0 + 1 / fps, Math.round(l.t1 * fps) / fps));
        if (t0 >= T) {
            if (l.kind === 'png') pngIdx++;
            if (l.kind === 'pngseq') pngIdx += (l.frames || []).length;
            return;
        }
        if (l.kind === 'pngseq') {
            (l.frames || []).forEach((fr, j) => {
                const file = pngPaths[pngIdx++];
                if (!file) return;
                const tA = Math.max(t0, t0 + (fr.at || 0));
                const tB = j + 1 < l.frames.length ? t0 + (l.frames[j + 1].at || 0) : t1;
                if (tB > tA + 1e-4) {
                    graphicSlices.push({
                        file,
                        t0: tA,
                        t1: tB,
                        x: Math.round(fr.x),
                        y: Math.round(fr.y),
                        anim: 'none',
                        fadeIn: 0,
                        fadeOut: 0,
                    });
                }
            });
            return;
        }
        if (l.kind === 'png') {
            const file = pngPaths[pngIdx++];
            if (!file) return;
            graphicSlices.push({
                file,
                t0,
                t1,
                x: l.x,
                y: l.y,
                w: l.w,
                h: l.h,
                anim: l.anim || 'none',
                animDur: l.animDur,
                fadeIn: l.fadeIn || 0,
                fadeOut: l.fadeOut || 0,
            });
        }
    });

    if (graphicSlices.length > 0) {
        // Çakışmayan katmanları aynı parçalı kanala koy (Cluster into tracks)
        const tracks = [];
        const sortedSlices = [...graphicSlices].sort((a, b) => a.t0 - b.t0);
        for (const sl of sortedSlices) {
            let placed = false;
            for (const tr of tracks) {
                const last = tr[tr.length - 1];
                if (sl.t0 >= last.t1 - 1e-4) {
                    tr.push(sl);
                    placed = true;
                    break;
                }
            }
            if (!placed) tracks.push([sl]);
        }

        tracks.forEach((track, trIdx) => {
            const trackParts = [];
            let cursor = 0;
            track.forEach((sl, j) => {
                const t0 = sl.t0;
                const dur = sl.t1 - sl.t0;
                if (dur <= 1e-4) return;
                if (t0 > cursor + 1e-4) {
                    const gap = t0 - cursor;
                    fg.push(`color=c=black@0:s=${OW}x${OH}:r=${fps}:d=${f6(gap)},format=rgba[gg_${trIdx}_${j}]`);
                    trackParts.push(`[gg_${trIdx}_${j}]`);
                }
                const idx = addInput(['-loop', '1', '-framerate', String(fps), '-t', f4(dur + 1 / fps)], sl.file);
                const chain = ['format=rgba'];
                const dAnim = Math.min(Math.max(0.08, Number(sl.animDur) || 0.45), dur / 2);
                const sc = animScale(sl.anim, f4(dAnim));
                if (sc) chain.push(sc);
                const fi = Math.min(sl.fadeIn || 0, dur / 2), fo = Math.min(sl.fadeOut || 0, dur / 2);
                const introFade = (!fi && sl.anim && sl.anim !== 'none' && sl.anim !== 'shake' && sl.anim !== 'typewriter') ? dAnim : fi;
                if (introFade > 0.01) chain.push(`fade=t=in:st=0:d=${f4(introFade)}:alpha=1`);
                if (fo > 0.01) chain.push(`fade=t=out:st=${f4(dur - fo)}:d=${f4(fo)}:alpha=1`);

                const pos = overlayPos(sl, 0);
                const posExtra = (typeof pos.x === 'string' || typeof pos.y === 'string') ? ':eval=frame' : '';
                const itemLab = `sl_${trIdx}_${j}`;
                fg.push(`[${idx}:v]${chain.join(',')}[${itemLab}]`);
                fg.push(`color=c=black@0:s=${OW}x${OH}:r=${fps}:d=${f6(dur)},format=rgba[cbg_${trIdx}_${j}]`);
                fg.push(`[cbg_${trIdx}_${j}][${itemLab}]overlay=${pos.x}:${pos.y}${posExtra}:format=auto[blk_${trIdx}_${j}]`);
                trackParts.push(`[blk_${trIdx}_${j}]`);
                cursor = sl.t1;
            });

            if (cursor < T - 1e-4) {
                const gapEnd = T - cursor;
                fg.push(`color=c=black@0:s=${OW}x${OH}:r=${fps}:d=${f6(gapEnd)},format=rgba[gapEnd_${trIdx}]`);
                trackParts.push(`[gapEnd_${trIdx}]`);
            }

            fg.push(`${trackParts.join('')}concat=n=${trackParts.length}:v=1:a=0[gTrack_${trIdx}]`);
            overlay(`[gTrack_${trIdx}]`, 0, 0, ':format=auto');
        });
    }

    fg.push(`[cv${cv}]format=yuv420p,setsar=1[vout]`);

    return { inputs, filter: fg.join(';\n'), totalFrames, T, fps, OW, OH };
}

/* ------------------------------------------------------------------ çalıştırma */

/**
 * @returns {{ promise: Promise<{success?:boolean, canceled?:boolean, outputPath?:string}>, cancel: ()=>void }}
 */
function startRender({ ffmpegPath, spec, outputPath, onProgress }) {
    const handle = { canceled: false, child: null };
    const cancel = () => { handle.canceled = true; try { handle.child && handle.child.kill('SIGKILL'); } catch (_) { } };

    const promise = (async () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wispcut-'));
        const cleanup = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) { } };
        try {
            // dosya kontrolleri → anlaşılır hata
            const need = [...(spec.segments || []).map((s) => s.path), ...(spec.audio || []).map((a) => a.path)];
            for (const f of need) if (!fs.existsSync(f)) throw new Error(`Kaynak dosya bulunamadı: ${f}`);

            const pngPaths = [];
            let k = 0;
            for (const l of spec.layers || []) {
                if (l.kind === 'png') {
                    const p = path.join(tmp, `ov${k++}.png`);
                    fs.writeFileSync(p, Buffer.from(l.png));
                    pngPaths.push(p);
                } else if (l.kind === 'pngseq') {
                    for (const fr of l.frames || []) {
                        const p = path.join(tmp, `ov${k++}.png`);
                        fs.writeFileSync(p, Buffer.from(fr.png));
                        pngPaths.push(p);
                    }
                }
            }

            const plan = buildPlan(spec, pngPaths);
            const major = await ffmpegMajor(ffmpegPath);
            const encoders = [spec.encoder && spec.encoder !== 'libx264' ? spec.encoder : null, 'libx264'].filter(Boolean);

            let lastErr = '';
            for (const enc of encoders) {
                if (handle.canceled) break;
                const args = ['-hide_banner', '-y', '-loglevel', 'warning', '-nostats', '-progress', 'pipe:1', '-stats_period', '0.5'];
                for (const inp of plan.inputs) args.push(...inp);
                if (plan.filter.length > 3500) {
                    const sp = path.join(tmp, 'graph.txt');
                    fs.writeFileSync(sp, plan.filter);
                    args.push(major >= 7 ? '-/filter_complex' : '-filter_complex_script', sp);
                } else {
                    args.push('-filter_complex', plan.filter);
                }
                args.push(
                    '-map', '[vout]', '-map', '[aout]',
                    ...encoderArgs(enc, spec.quality || 'high', plan.OW, plan.OH, plan.fps),
                    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
                    '-movflags', '+faststart',
                    '-t', f4(plan.T),
                    outputPath
                );

                const res = await new Promise((resolve) => {
                    let child;
                    try { child = spawn(ffmpegPath, args, { windowsHide: true }); }
                    catch (e) { resolve({ code: -1, err: String(e) }); return; }
                    handle.child = child;
                    let tail = '';
                    let buf = '';
                    const t0 = Date.now();
                    child.stdout.on('data', (d) => {
                        buf += d.toString();
                        const lines = buf.split('\n'); buf = lines.pop();
                        for (const line of lines) {
                            const m = line.match(/^out_time_(us|ms)=(\d+)/);
                            if (m && onProgress) {
                                const sec = parseInt(m[2], 10) / (m[1] === 'ms' ? 1e3 : 1e6);
                                const pct = Math.max(0, Math.min(99, Math.floor((sec / plan.T) * 100)));
                                const elapsed = (Date.now() - t0) / 1000;
                                const speedX = elapsed > 0.5 ? sec / elapsed : 0;
                                const eta = speedX > 0 ? Math.max(0, (plan.T - sec) / speedX) : null;
                                onProgress({ pct, eta, speed: speedX });
                            }
                        }
                    });
                    child.stderr.on('data', (d) => { tail = (tail + d.toString()).slice(-6000); });
                    child.on('error', (e) => resolve({ code: -1, err: String(e) }));
                    child.on('close', (code) => resolve({ code, err: tail }));
                });

                if (handle.canceled) break;
                if (res.code === 0) { onProgress && onProgress({ pct: 100, eta: 0, speed: 0 }); return { success: true, outputPath, encoder: enc }; }
                lastErr = res.err;
                try { fs.rmSync(outputPath, { force: true }); } catch (_) { }
                // GPU encoder başarısızsa döngü libx264 ile tekrar dener
            }

            if (handle.canceled) { try { fs.rmSync(outputPath, { force: true }); } catch (_) { } return { canceled: true }; }
            throw new Error('FFmpeg render başarısız.\n' + String(lastErr).split('\n').slice(-14).join('\n'));
        } finally {
            cleanup();
        }
    })();

    return { promise, cancel };
}

module.exports = { fixAsarPath, probeMedia, extractWaveform, mediaThumb, detectEncoders, buildPlan, encoderArgs, startRender, atempoChain };