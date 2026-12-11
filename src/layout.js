// Tepe yerleşimi: aileler için sabit, diğerleri için deterministik kuvvet yönelimli.
import { mulberry32 } from './graph.js';

const MARGIN = 24;
const LEAF_PULL = 3;      // yaprak kenarlarında çekim katsayısı
const SEPARATION = 0.55; // en küçük tepe aralığı / √(alan/n)

/** k noktayı merkez çevresinde, ilk nokta tepede olacak biçimde çembere dizer. */
const onCircle = (k, cx, cy, r) => Array.from({ length: k }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / k;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
});

/** k noktayı [lo, hi] aralığında eşit aralıkla dizer (k = 1 → orta). */
const spread = (k, lo, hi) => Array.from({ length: k }, (_, i) => (k === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * i) / (k - 1)));

function column(k, x, height) {
    return spread(k, MARGIN, height - MARGIN).map((y) => ({ x, y }));
}

/**
 * Fruchterman–Reingold; 300 iterasyon, tohumlu başlangıç. Yaprak kenarları daha güçlü çeker
 * (yapraklar dışarı savrulup çekirdeği sıkıştırmasın). Sonra kutuya iki eksende ayrı ayrı
 * yayılır ve birbirine çok yakın tepeler itilerek ayrılır (projeksiyonda okunurluk).
 */
function forceLayout(g, width, height, seed) {
    const n = g.n;
    if (n === 0) return [];
    const rng = mulberry32(seed);
    const w = width - 2 * MARGIN, h = height - 2 * MARGIN;
    const pos = Array.from({ length: n }, () => ({ x: rng() * w, y: rng() * h }));
    const k = Math.sqrt((w * h) / n) * 0.8;
    let temp = w / 10;
    const cool = temp / 301;

    for (let it = 0; it < 300; it++) {
        const dx = new Float64Array(n), dy = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                let ex = pos[i].x - pos[j].x, ey = pos[i].y - pos[j].y;
                let d = Math.hypot(ex, ey);
                if (d < 0.01) { ex = (rng() - 0.5) * 0.1; ey = (rng() - 0.5) * 0.1; d = Math.hypot(ex, ey) || 0.01; }
                const f = (k * k) / d / d;   // itme: k²/d, birim vektörle çarpılmış
                dx[i] += ex * f; dy[i] += ey * f;
                dx[j] -= ex * f; dy[j] -= ey * f;
            }
        }
        for (let u = 0; u < n; u++) {
            for (const v of g.adj[u]) {
                if (v < u) continue;
                const ex = pos[u].x - pos[v].x, ey = pos[u].y - pos[v].y;
                const d = Math.hypot(ex, ey) || 0.01;
                const leaf = g.adj[u].length === 1 || g.adj[v].length === 1 ? LEAF_PULL : 1;
                const f = (leaf * d) / k;   // çekim: d²/k, birim vektörle çarpılmış
                dx[u] -= ex * f; dy[u] -= ey * f;
                dx[v] += ex * f; dy[v] += ey * f;
            }
        }
        for (let i = 0; i < n; i++) {
            const d = Math.hypot(dx[i], dy[i]) || 1;
            const s = Math.min(d, temp) / d;
            pos[i].x += dx[i] * s;
            pos[i].y += dy[i] * s;
        }
        temp -= cool;
    }

    // Sınırlayıcı kutuyu iki eksende ayrı ölçekle kutuya yay (tüm genişlik kullanılsın).
    const xs = pos.map((q) => q.x), ys = pos.map((q) => q.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const fit = (v, lo, hi, size) => (hi - lo > 1e-9 ? ((v - lo) * size) / (hi - lo) : size / 2);
    const P = pos.map((q) => ({ x: fit(q.x, x0, x1, w), y: fit(q.y, y0, y1, h) }));

    // Ayrıştırma: dmin'den yakın çiftleri eşit paylarla it, kutu içinde tut.
    const dmin = Math.min(SEPARATION * Math.sqrt((w * h) / n), 90);
    for (let it = 0; it < 60; it++) {
        let moved = false;
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                let ex = P[i].x - P[j].x, ey = P[i].y - P[j].y;
                let d = Math.hypot(ex, ey);
                if (d >= dmin) continue;
                moved = true;
                if (d < 1e-6) { ex = 1; ey = 0; d = 1; }
                const push = (dmin - d) / 2 / d;
                P[i].x += ex * push; P[i].y += ey * push;
                P[j].x -= ex * push; P[j].y -= ey * push;
            }
        }
        for (const q of P) { q.x = Math.min(w, Math.max(0, q.x)); q.y = Math.min(h, Math.max(0, q.y)); }
        if (! moved) break;
    }
    return P.map((q) => ({ x: MARGIN + q.x, y: MARGIN + q.y }));
}

/**
 * @param {import('./graph.js').Graph} g
 * @returns {{x:number,y:number}[]}  tepe i → noktası; hepsi 24 px kenar boşluğuyla kutu içinde.
 */
export function layout(g, { width = 1000, height = 640, seed = 1 } = {}) {
    const cx = width / 2, cy = height / 2;
    const R = Math.min(width, height) / 2 - MARGIN;
    const f = g.family;
    switch (f?.type) {
        case 'P':
            return spread(g.n, MARGIN, width - MARGIN).map((x) => ({ x, y: cy }));
        case 'C':
        case 'K':
            return onCircle(g.n, cx, cy, R);
        case 'W':
            return [...onCircle(g.n - 1, cx, cy, R), { x: cx, y: cy }];
        case 'Kab':
        case 'star': {
            const a = f.type === 'star' ? 1 : f.a;
            return [...column(a, width * 0.3, height), ...column(g.n - a, width * 0.7, height)];
        }
        case 'petersen': {
            const outer = onCircle(5, cx, cy, R), inner = onCircle(5, cx, cy, R * 0.45);
            return [...outer, ...inner];
        }
        case 'random':
            return forceLayout(g, width, height, f.seed ?? seed);
        default:
            return forceLayout(g, width, height, seed);
    }
}
