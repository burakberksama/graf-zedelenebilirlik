// Graf zedelenebilirliği: n > EXACT_LIMIT için zaman bütçeli yerel arama.
// t ve I için üst sınır, r için alt sınır verir; döndürülen her X değeri evaluate ile doğrulanır.
import { components, mulberry32 } from './graph.js';
import { EXACT_LIMIT, INF, evaluate, exact } from './params.js';

const BIG = 1e9;          // ω ≤ 1 olan (t ve r için geçersiz) kümelerin maliyeti
const EPS = 1e-6;         // eşit maliyetlerde bileşenleri küçültmeyi tercih eden ikincil terim
const PROGRESS_STEPS = 63;

/** Her parametre için küçültülecek maliyet. ω ≤ 1 iken t ve r geçersizdir (≥ BIG). */
const COSTS = {
    t: (k, omega, m, tie) => (omega > 1 ? k / omega + tie : BIG + m),
    I: (k, omega, m, tie) => k + m + tie,
    r: (k, omega, m, tie) => (omega > 1 ? -(omega - k - m) + tie : BIG + m),
};

function search(g, param, budgetMs, rand, report) {
    const n = g.n;
    const costOf = COSTS[param];
    const removed = new Uint8Array(n);
    const scale = EPS / (n * n);
    const evalCost = () => {
        let k = 0;
        for (let v = 0; v < n; v++) k += removed[v];
        const { omega, m, compOf } = components(g, removed);
        const size = new Int32Array(omega);
        for (let v = 0; v < n; v++) if (compOf[v] >= 0) size[compOf[v]]++;
        let sq = 0;
        for (let c = 0; c < omega; c++) sq += size[c] * size[c];
        return costOf(k, omega, m, sq * scale);
    };

    const start = Date.now();
    const deadline = start + budgetMs;
    let tick = 0;
    const expired = () => {
        if ((++tick & 7) !== 0) return false;
        const now = Date.now();
        report(Math.min(1, (now - start) / budgetMs));
        return now >= deadline;
    };

    let bestCost = Infinity;
    let bestX = null;
    const consider = (cost) => {
        if (cost < bestCost && cost < BIG) {
            bestCost = cost;
            bestX = [];
            for (let v = 0; v < n; v++) if (removed[v]) bestX.push(v);
        }
    };
    const load = (X) => { removed.fill(0); for (const v of X) removed[v] = 1; };
    const shuffle = (a) => {
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    };

    /** removed'tan başlayıp yerel en iyiye iner: ekle/çıkar, sonra değiş tokuş. */
    const descend = () => {
        let cur = evalCost();
        consider(cur);
        let improved = true;
        while (improved) {
            improved = false;
            for (const u of shuffle([...Array(n).keys()])) {
                removed[u] ^= 1;
                const c = evalCost();
                if (c < cur) { cur = c; improved = true; consider(c); } else removed[u] ^= 1;
                if (expired()) return;
            }
            const inX = [], out = [];
            for (let v = 0; v < n; v++) (removed[v] ? inX : out).push(v);
            shuffle(inX); shuffle(out);
            for (const x of inX) {
                for (const y of out) {
                    if (! removed[x] || removed[y]) continue;
                    removed[x] = 0; removed[y] = 1;
                    const c = evalCost();
                    if (c < cur) { cur = c; improved = true; consider(c); break; }
                    removed[x] = 1; removed[y] = 0;
                    if (expired()) return;
                }
            }
        }
    };

    // Başlangıç 1: ∅
    load([]);
    descend();
    // Başlangıç 2: derecesi en yüksek tepeden açgözlü ekleme (en iyi önek)
    if (Date.now() < deadline) {
        const order = [...Array(n).keys()].sort((a, b) => g.adj[b].length - g.adj[a].length || a - b);
        load([]);
        let pre = Infinity, preLen = 0;
        for (let i = 0; i < n - 1; i++) {
            if (Date.now() >= deadline) break;
            removed[order[i]] = 1;
            const c = evalCost();
            consider(c);
            if (c < pre) { pre = c; preLen = i + 1; }
        }
        load(order.slice(0, preLen));
        descend();
    }
    // Sonrası: dönüşümlü rastgele küçük küme ve en iyinin bozulmuş hâli
    let round = 0;
    while (Date.now() < deadline) {
        if ((round++ & 1) === 1 && bestX) {
            load(bestX);
            const flips = 1 + Math.floor(rand() * 3);
            for (let i = 0; i < flips; i++) removed[Math.floor(rand() * n)] ^= 1;
        } else {
            removed.fill(0);
            const size = 1 + Math.floor(rand() * Math.max(1, Math.ceil(n / 3)));
            for (let i = 0; i < size; i++) removed[Math.floor(rand() * n)] = 1;
        }
        descend();
        report(Math.min(1, (Date.now() - start) / budgetMs));
    }
    return bestX;
}

/** I değeri değişmeden çıkarılabilen tepeleri atar (eşitlikte küçük k, exact ile aynı). */
function trimForI(g, X) {
    let cur = [...X];
    let value = evaluate(g, cur).I;
    for (const v of X) {
        const next = cur.filter((u) => u !== v);
        if (evaluate(g, next).I <= value) cur = next;
    }
    return cur;
}

/**
 * Aramaların bulduğu X'lerden sonuç nesnesini kurar; t ve r bağımsız ele alınır.
 * Küme bulunamadıysa tam graf kuralı yalnızca graf gerçekten tamsa uygulanır,
 * aksi halde sonuç { value: null, X: null } kalır (arayüz "bulunamadı" gösterir).
 */
export function assemble(g, found, IX) {
    const n = g.n;
    const complete = n >= 2 && g.adj.reduce((s, a) => s + a.length, 0) === n * (n - 1);
    const rule = evaluate(g, []).omega > 1 ? { rule: 'disconnected' } : {};
    const I = { value: evaluate(g, IX).I, X: IX, ...rule };
    const t = found.t
        ? { value: evaluate(g, found.t).t, X: found.t, ...rule }
        : { value: complete ? INF : null, X: null };
    const r = found.r
        ? { value: evaluate(g, found.r).r, X: found.r, ...rule }
        : complete
            ? { value: 1 - n, X: Array.from({ length: n - 1 }, (_, i) => i), rule: 'complete' }
            : { value: null, X: null };
    return { t, I, r, exact: false, bound: { t: 'upper', I: 'upper', r: 'lower' } };
}

/** Üç parametre için ayrı bütçeyle (budgetMs her biri) yaklaşık en iyi X'ler. */
export function heuristic(g, { budgetMs = 700, seed = 1 } = {}, onProgress) {
    const n = g.n;
    const rand = mulberry32(seed);
    let lastStep = -1;
    const emit = (frac) => {
        if (! onProgress) return;
        const step = Math.floor(frac * PROGRESS_STEPS);
        if (step > lastStep) { lastStep = step; onProgress(step / PROGRESS_STEPS); }
    };
    const params = ['t', 'I', 'r'];
    const found = {};
    params.forEach((p, i) => {
        found[p] = search(g, p, budgetMs, rand, (f) => emit((i + f) / params.length));
    });
    if (onProgress) onProgress(1);

    return assemble(g, found, trimForI(g, found.I));
}

/** n ≤ EXACT_LIMIT ise kesin, değilse sezgisel çözüm. */
export function solve(g, onProgress) {
    return g.n <= EXACT_LIMIT ? exact(g, onProgress) : heuristic(g, {}, onProgress);
}
