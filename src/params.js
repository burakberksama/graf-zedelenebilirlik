// Graf zedelenebilirliği: rasyonel sayı, bir X için değerlendirme, kesin çözücü.
// Tanımlar: t = min |X|/ω(G−X) (ω>1), I = min |X|+m(G−X), r = max ω−|X|−m (ω>1).
import { components } from './graph.js';

export const EXACT_LIMIT = 22;

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

/** Sadeleştirilmiş oran p/q; q = 0 ise ∞ ({p:1,q:0}). */
export function ratio(p, q) {
    if (q === 0) return { p: 1, q: 0 };
    const d = gcd(p, q) || 1;
    return { p: p / d, q: q / d };
}

export const INF = { p: 1, q: 0 };

/** x < y → −1, eşit → 0, x > y → 1. ∞ en büyüktür. */
export function cmpRatio(x, y) {
    const a = x.p * y.q;
    const b = y.p * x.q;
    if (x.q === 0 || y.q === 0) return x.q === y.q ? 0 : (x.q === 0 ? 1 : -1);
    return a < b ? -1 : (a > b ? 1 : 0);
}

export function ratioText(r) {
    if (r.q === 0) return '∞';
    return r.q === 1 ? String(r.p) : `${r.p}/${r.q}`;
}

/** X silindikten sonra parametreler. t ve r yalnızca omega > 1 iken dolu. */
export function evaluate(g, X) {
    const removed = new Uint8Array(g.n);
    for (const v of X) removed[v] = 1;
    const k = removed.reduce((s, x) => s + x, 0);
    const { omega, m, compOf } = components(g, removed);
    return {
        k,
        omega,
        m,
        compOf,
        t: omega > 1 ? ratio(k, omega) : null,
        I: k + m,
        r: omega > 1 ? omega - k - m : null,
    };
}

const ctz = (x) => 31 - Math.clz32(x & -x);
const popcount = (x) => {
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
const maskToList = (mask) => {
    const out = [];
    for (let v = 0; mask >>> v; v++) if ((mask >>> v) & 1) out.push(v);
    return out;
};

/** Aynı büyüklükteki a ve b için a, sözlük sırasında b'den küçük mü? */
const lexSmaller = (a, b) => {
    const d = a ^ b;
    return d !== 0 && ((a & -d) !== 0);
};
/** (değer-önceliği eşit iken) aday (k, mask), mevcut (bk, bmask)'tan iyi mi? */
const tieBetter = (k, mask, bk, bmask) => k < bk || (k === bk && lexSmaller(mask, bmask));

export function exact(g, onProgress) {
    const n = g.n;
    if (n > EXACT_LIMIT) throw new Error(`exact: n=${n} > ${EXACT_LIMIT}`);
    if (n < 2) {
        return { t: { value: null, X: null }, I: { value: n, X: [] }, r: { value: null, X: null }, exact: true };
    }
    const adjMask = new Int32Array(n);
    for (let v = 0; v < n; v++) for (const u of g.adj[v]) adjMask[v] |= 1 << u;
    const full = n === 32 ? -1 : (1 << n) - 1;
    const total = 2 ** n;
    const chunk = Math.max(1, total / 64);

    let tp = 0, tq = 0, tk = 0, tMask = -1;      // en iyi t = tp/tq (tq = 0: henüz yok)
    let iVal = Infinity, iK = 0, iMask = 0;
    let rVal = -Infinity, rK = 0, rMask = -1;
    let nextReport = chunk;

    for (let mask = 0; mask < total; mask++) {
        if (onProgress && mask >= nextReport) {
            onProgress(mask / total);
            nextReport += chunk;
        }
        const k = popcount(mask);
        let rem = full & ~mask;
        let omega = 0;
        let m = 0;
        while (rem !== 0) {
            let comp = rem & -rem;
            let frontier = comp;
            while (frontier !== 0) {
                const v = ctz(frontier);
                frontier &= frontier - 1;
                const nb = adjMask[v] & rem & ~comp;
                comp |= nb;
                frontier |= nb;
            }
            rem &= ~comp;
            omega++;
            const size = popcount(comp);
            if (size > m) m = size;
        }
        const iv = k + m;
        if (iv < iVal || (iv === iVal && tieBetter(k, mask, iK, iMask))) { iVal = iv; iK = k; iMask = mask; }
        if (omega > 1) {
            // k/omega < tp/tq  <=>  k*tq < tp*omega
            const lhs = k * tq;
            const rhs = tp * omega;
            if (tMask === -1 || lhs < rhs || (lhs === rhs && tieBetter(k, mask, tk, tMask))) {
                tp = k; tq = omega; tk = k; tMask = mask;
            }
            const rv = omega - k - m;
            if (rv > rVal || (rv === rVal && tieBetter(k, mask, rK, rMask))) { rVal = rv; rK = k; rMask = mask; }
        }
    }
    if (onProgress) onProgress(1);

    const disconnected = tMask === 0; // X = ∅ ile ω > 1 → t = 0
    const rule = disconnected ? { rule: 'disconnected' } : {};
    if (tMask === -1) {
        const X = Array.from({ length: n - 1 }, (_, i) => i);
        return {
            t: { value: INF, X: null },
            I: { value: iVal, X: maskToList(iMask) },
            r: { value: 1 - n, X, rule: 'complete' },
            exact: true,
        };
    }
    return {
        t: { value: ratio(tp, tq), X: maskToList(tMask), ...rule },
        I: { value: iVal, X: maskToList(iMask), ...rule },
        r: { value: rVal, X: maskToList(rMask), ...rule },
        exact: true,
    };
}
