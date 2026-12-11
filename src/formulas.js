// Hazır ailelerin kapalı formülleri, kaynak anahtarları ve bilinen optimal X yapıları.
// Kaynak anahtarları: chvatal1973, bagga1992, li2005, brute (yapı argümanı + kaba kuvvet).
// Tüm değerler kaba kuvvetle doğrulandı (tests/js/fixtures/graph-vuln-families.json).
import { ratio, INF } from './params.js';

/** ⌈2√x⌉, yalnızca tam sayı aritmetiğiyle: en küçük k, k² ≥ 4x. */
function ceil2sqrt(x) {
    let k = Math.floor(Math.sqrt(4 * x));
    while (k * k < 4 * x) k++;
    while (k > 0 && (k - 1) * (k - 1) >= 4 * x) k--;
    return k;
}

/** Aralık dışı aileleri eşdeğerine çevirir; tanımsızsa null. */
function normalize(f) {
    switch (f.type) {
        case 'P':
            if (f.n === 2) return { type: 'K', n: 2 };
            return f.n >= 3 ? f : null;
        case 'C':
            if (f.n === 3) return { type: 'K', n: 3 };
            return f.n >= 4 ? f : null;
        case 'W':
            if (f.n === 3) return { type: 'K', n: 4 };
            return f.n >= 4 ? f : null;
        case 'K':
            return f.n >= 2 ? f : null;
        case 'star':
            if (f.n === 1) return { type: 'K', n: 2 };
            return f.n >= 2 ? f : null;
        case 'Kab': {
            const [a, b] = f.a <= f.b ? [f.a, f.b] : [f.b, f.a];
            if (a < 1) return null;
            if (a === 1) {
                const st = normalize({ type: 'star', n: b });
                // Merkez, tek tepeli taraftır: a ≤ b ise 0, değilse B tarafının tek tepesi (a)
                return st.type === 'star' ? { ...st, centre: f.a <= f.b ? 0 : f.a } : st;
            }
            return { type: 'Kab', a, b, swapped: f.a > f.b };
        }
        case 'petersen':
            return f;
        default:
            return null;
    }
}

/**
 * Kapalı formül değerleri ve kaynak anahtarları; formülü olmayan aile için null.
 * @returns {{ t: Ratio, I: number, r: number, source: { t: string, I: string, r: string } } | null}
 */
export function familyValues(f) {
    const g = normalize(f);
    if (! g) return null;
    const { n, a, b } = g;
    switch (g.type) {
        case 'P': // t: yapı argümanı; I: Bagga vd. 1992, Teorem 2.1; r: Li vd. 2005, Sonuç 1
            return { t: ratio(1, 2), I: ceil2sqrt(n + 1) - 2, r: n % 2 ? 0 : -1, source: { t: 'brute', I: 'bagga1992', r: 'li2005' } };
        case 'C': // t: Chvátal 1973 (her çevre 1-tough; t ≤ κ/2); I: Bagga vd. 1992; r: Li vd. 2005, Teorem 2
            return { t: ratio(1, 1), I: ceil2sqrt(n) - 1, r: n % 2 ? -2 : -1, source: { t: 'chvatal1973', I: 'bagga1992', r: 'li2005' } };
        case 'K': // t: ∞ kuralı (Chvátal 1973); I: Bagga vd. 1992; r: 1 − n kuralı (Li vd. 2005)
            return { t: INF, I: n, r: 1 - n, source: { t: 'chvatal1973', I: 'bagga1992', r: 'li2005' } };
        case 'star': // K₁,ₙ — t: Chvátal 1973, Önerme 1.5; I: Bagga vd. 1992; r: Li vd. 2005, Sonuç 2
            return { t: ratio(1, n), I: 2, r: n - 2, source: { t: 'chvatal1973', I: 'bagga1992', r: 'li2005' } };
        case 'Kab': // Kₐ,ᵦ (a ≤ b) — t: Chvátal 1973, Önerme 1.5; I: Bagga vd. 1992; r: Li vd. 2005, Sonuç 3
            return { t: ratio(a, b), I: a + 1, r: b - a - 1, source: { t: 'chvatal1973', I: 'bagga1992', r: 'li2005' } };
        case 'W': // Wₙ: yapı argümanı, n ≤ 12 için kaba kuvvetle doğrulandı
            return { t: ratio(Math.floor(n / 2) + 1, Math.floor(n / 2)), I: ceil2sqrt(n), r: n % 2 ? -3 : -2, source: { t: 'brute', I: 'brute', r: 'brute' } };
        case 'petersen': // t: Chvátal 1973 (ayrıca Bauer vd. 2006); I, r: kaba kuvvet
            return { t: ratio(4, 3), I: 6, r: -3, source: { t: 'chvatal1973', I: 'brute', r: 'brute' } };
        default:
            return null;
    }
}

const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/**
 * Bilinen optimal X yapısı (tepe numaralaması graph.js'e göre); kodlanmamışsa null.
 * @param {'t'|'I'|'r'} param
 */
export function familyOptimalX(f, param) {
    const g = normalize(f);
    if (! g) return null;
    switch (g.type) {
        case 'Kab': // küçük taraf: A = [0..a-1], B = [a..a+b-1] (a > b girildiyse B küçüktür)
            return g.swapped ? range(f.a, f.a + f.b) : range(0, g.a);
        case 'star':
            return [g.centre ?? 0];
        case 'K':
            return param === 'I' ? [] : param === 'r' ? range(0, g.n - 1) : null;
        case 'P':
            return param === 't' ? [1] : null;
        case 'C':
            return param === 't' ? [0, 2] : null;
        case 'W': {
            if (param !== 't') return null;
            const h = Math.floor(g.n / 2);
            return [...range(0, h).map((i) => 2 * i), g.n];
        }
        default:
            return null;
    }
}
