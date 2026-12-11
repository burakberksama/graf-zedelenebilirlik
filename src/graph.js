// Graf çekirdeği: tip, aile üreteçleri, tohumlu rastgele graf, bileşen hesabı.
// Tepe numaralama (formüller ve yapılar buna dayanır): Pₙ ve Cₙ 0…n−1 sırayla;
// Kₐ,ᵦ: A tarafı 0…a−1, B tarafı a…a+b−1; yıldız = Kab(1, n), merkez 0;
// Wₙ: jant 0…n−1, merkez n; Petersen: dış beşgen 0–4, iç yıldız 5–9, kollar i ~ i+5;
// IEEE şebekeleri (grids.js): tepe v = bara v + 1.
import { GRIDS } from './grids.js';

/** @typedef {{ n: number, adj: number[][], family?: Family }} Graph */
/** @typedef {{ type: 'P'|'C'|'K'|'Kab'|'W'|'star'|'petersen'|'random'|'drawn'|'grid', id?: string, n?: number, a?: number, b?: number, p?: number, seed?: number }} Family */

/** Kenar listesinden graf kurar; komşu listeleri sıralı ve tekrarsız, döngü yok. */
export function fromEdges(n, edges, family) {
    const sets = Array.from({ length: n }, () => new Set());
    for (const [u, v] of edges) {
        if (u === v) continue;
        sets[u].add(v);
        sets[v].add(u);
    }
    const g = { n, adj: sets.map((s) => [...s].sort((x, y) => x - y)) };
    if (family) g.family = family;
    return g;
}

export const path = (n) =>
    fromEdges(n, Array.from({ length: Math.max(0, n - 1) }, (_, i) => [i, i + 1]), { type: 'P', n });

export const cycle = (n) =>
    fromEdges(n, Array.from({ length: n }, (_, i) => [i, (i + 1) % n]), { type: 'C', n });

export function complete(n) {
    const e = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) e.push([i, j]);
    return fromEdges(n, e, { type: 'K', n });
}

export function bipartite(a, b) {
    const e = [];
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) e.push([i, a + j]);
    return fromEdges(a + b, e, { type: 'Kab', a, b });
}

/** n yapraklı yıldız (n + 1 tepe), merkez 0. */
export function star(n) {
    const g = bipartite(1, n);
    g.family = { type: 'star', n };
    return g;
}

/** n jantlı çark: jant 0…n−1, merkez n (toplam n + 1 tepe). */
export function wheel(n) {
    const e = [];
    for (let i = 0; i < n; i++) e.push([i, (i + 1) % n], [i, n]);
    return fromEdges(n + 1, e, { type: 'W', n });
}

export function petersen() {
    const e = [];
    for (let i = 0; i < 5; i++) e.push([i, (i + 1) % 5], [5 + i, 5 + ((i + 2) % 5)], [i, i + 5]);
    return fromEdges(10, e, { type: 'petersen' });
}

/** IEEE test sistemi (gerçek elektrik iletim şebekesi). */
export function grid(id) {
    const d = GRIDS[id];
    if (! d) throw new Error(`grid: bilinmeyen şebeke "${id}"`);
    return fromEdges(d.n, d.edges, { type: 'grid', id });
}

/** Mulberry32: tohumdan [0,1) dizisi üreten küçük, tekrarlanabilir RNG. */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Erdős–Rényi G(n, p); bileşenler sırayla birleştirilir, sonuç hep bağlıdır. */
export function random(n, p, seed) {
    const rng = mulberry32(seed);
    const e = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rng() < p) e.push([i, j]);

    const g = fromEdges(n, e);
    const { omega, compOf } = components(g, new Uint8Array(n));
    if (omega > 1) {
        const members = Array.from({ length: omega }, () => []);
        compOf.forEach((k, v) => members[k].push(v));
        for (let i = 0; i < omega - 1; i++) {
            const u = members[i][Math.floor(rng() * members[i].length)];
            const v = members[i + 1][Math.floor(rng() * members[i + 1].length)];
            e.push([u, v]);
        }
    }
    return fromEdges(n, e, { type: 'random', n, p, seed });
}

/** Aile tanımından graf üretir ('drawn' çizimle gelir, burada desteklenmez). */
export function fromFamily(f) {
    switch (f.type) {
        case 'P': return path(f.n);
        case 'C': return cycle(f.n);
        case 'K': return complete(f.n);
        case 'Kab': return bipartite(f.a, f.b);
        case 'W': return wheel(f.n);
        case 'star': return star(f.n);
        case 'petersen': return petersen();
        case 'random': return random(f.n, f.p, f.seed);
        case 'grid': return grid(f.id);
        default: throw new Error(`fromFamily: desteklenmeyen aile "${f.type}"`);
    }
}

/**
 * G − X bileşenleri. removed[v] = 1 ise v silinmiştir (compOf = −1).
 * omega: bileşen sayısı, m: en büyük bileşenin tepe sayısı.
 */
export function components(g, removed) {
    const compOf = new Int32Array(g.n).fill(-1);
    let omega = 0;
    let m = 0;
    const stack = [];
    for (let s = 0; s < g.n; s++) {
        if (removed[s] || compOf[s] !== -1) continue;
        let size = 0;
        compOf[s] = omega;
        stack.push(s);
        while (stack.length) {
            const u = stack.pop();
            size++;
            for (const v of g.adj[u]) {
                if (! removed[v] && compOf[v] === -1) {
                    compOf[v] = omega;
                    stack.push(v);
                }
            }
        }
        if (size > m) m = size;
        omega++;
    }
    return { omega, m, compOf };
}

/** Her kenar bir kez, [u, v] ile u < v. */
export function edgesOf(g) {
    const e = [];
    for (let u = 0; u < g.n; u++) for (const v of g.adj[u]) if (u < v) e.push([u, v]);
    return e;
}

export const isConnected = (g) => components(g, new Uint8Array(g.n)).omega <= 1;
