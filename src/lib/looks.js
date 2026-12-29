/** Video ve görsel klip görünümleri — canvas filter + FFmpeg eşleniği. */

export const VIDEO_LOOKS = [
    { id: 'none', name: 'Orijinal', canvas: 'none', ffmpeg: '' },
    { id: 'cinematic', name: 'Sinematik', canvas: 'contrast(1.12) saturate(0.82) brightness(0.94)', ffmpeg: 'eq=contrast=1.12:saturation=0.82:brightness=-0.04,colorbalance=rs=-0.04:gs=0.02:bs=0.06' },
    { id: 'vivid', name: 'Canlı', canvas: 'contrast(1.18) saturate(1.45) brightness(1.04)', ffmpeg: 'eq=contrast=1.18:saturation=1.45:brightness=0.03' },
    { id: 'warm', name: 'Sıcak', canvas: 'sepia(0.18) saturate(1.2) brightness(1.04)', ffmpeg: 'eq=saturation=1.15:brightness=0.03,colorbalance=rs=0.12:gs=0.02:bs=-0.08' },
    { id: 'cold', name: 'Soğuk', canvas: 'saturate(0.9) hue-rotate(12deg) brightness(1.02)', ffmpeg: 'eq=saturation=0.9:brightness=0.02,colorbalance=rs=-0.06:bs=0.12' },
    { id: 'bw', name: 'Siyah-beyaz', canvas: 'grayscale(1) contrast(1.1)', ffmpeg: 'hue=s=0,eq=contrast=1.1' },
    { id: 'vintage', name: 'Vintage', canvas: 'sepia(0.45) contrast(0.92) saturate(0.85)', ffmpeg: 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,eq=contrast=0.92' },
    { id: 'night', name: 'Gece', canvas: 'brightness(0.78) contrast(1.2) saturate(0.7)', ffmpeg: 'eq=brightness=-0.12:contrast=1.2:saturation=0.7' },
];

export const lookOf = (id) => VIDEO_LOOKS.find((l) => l.id === id) || VIDEO_LOOKS[0];

export function ffmpegLookChain(id) {
    const L = lookOf(id);
    return L.ffmpeg ? `,${L.ffmpeg}` : '';
}

/** FFmpeg crop sarsıntısı — kaynak boyutta, sonra pad ile geri doldurulur */
export function ffmpegShake(intensity, SW, SH) {
    const k = Math.max(0, Math.min(1, intensity || 0));
    if (k < 0.02) return '';
    const m = Math.max(4, Math.round(18 * k));
    const w = Math.max(2, SW - m * 2);
    const h = Math.max(2, SH - m * 2);
    return `,crop=${w}:${h}:x='${m}+${m}*sin(n*0.85)':y='${m}+${Math.round(m * 0.75)}*cos(n*0.7)',scale=${SW}:${SH}:flags=bilinear`;
}

/** Canvas 2D için tüm renk derecelendirme ve keskinleştirme filtrelerini birleştirir */
export function buildCanvasFilter(item, cinemaRes = '1080p', clarityBoost = false) {
    const filters = [];

    // 0) Otomatik Süper Çözünürlük Netleştirme (Super-Resolution Clarity Engine)
    // 2K ve 4K modlarında veya "Süper Netlik" açıldığında, video dokusunu jilet gibi keskinleştirir
    if (cinemaRes === '2K' || (clarityBoost && cinemaRes === '1080p')) {
        filters.push('contrast(1.10) saturate(1.04) brightness(1.01)');
    } else if (cinemaRes === '4K') {
        filters.push('contrast(1.18) saturate(1.07) brightness(1.02)');
    } else if (clarityBoost) {
        filters.push('contrast(1.12) saturate(1.05)');
    }

    if (!item) return filters.length > 0 ? filters.join(' ') : 'none';

    // 1) Hazır Look filtresi
    const look = lookOf(item.look);
    if (look && look.canvas && look.canvas !== 'none') {
        filters.push(look.canvas);
    }

    // 2) Keskinleştirme (Clarity / Micro-contrast)
    const sharpen = Number(item.sharpen) || 0;
    if (sharpen > 0) {
        const sNorm = Math.min(100, Math.max(0, sharpen)) / 100;
        filters.push(`contrast(${(1 + sNorm * 0.28).toFixed(3)})`);
    }

    // 3) Doygunluk (Saturation) %0 - %200
    const sat = item.saturation !== undefined ? Number(item.saturation) : 100;
    if (sat !== 100) {
        filters.push(`saturate(${Math.max(0, sat)}%)`);
    }

    // 4) Kontrast (Contrast) %50 - %150
    const con = item.contrast !== undefined ? Number(item.contrast) : 100;
    if (con !== 100) {
        filters.push(`contrast(${Math.max(10, con)}%)`);
    }

    // 5) Parlaklık (Brightness) -%50 - +%50
    const bri = item.brightness !== undefined ? Number(item.brightness) : 0;
    if (bri !== 0) {
        filters.push(`brightness(${Math.max(10, 100 + bri)}%)`);
    }

    // 6) Renk Sıcaklığı (Temperature) -50 (Soğuk) - +50 (Sıcak)
    const temp = item.temperature !== undefined ? Number(item.temperature) : 0;
    if (temp > 0) {
        filters.push(`sepia(${(temp * 0.45).toFixed(1)}%)`);
    } else if (temp < 0) {
        filters.push(`hue-rotate(${(temp * 0.35).toFixed(1)}deg)`);
    }

    return filters.length > 0 ? filters.join(' ') : 'none';
}
