// URL sorgu dizgesi ↔ Family. Türler: rastgele, P, C, K, Kab, W, yildiz, petersen, ieee (ag=14|30|39|57).
import { GRIDS } from './grids.js';

const DEFAULT_RANDOM = { type: 'random', n: 16, p: 0.2, seed: 1 };
const FAMILY_TYPES = { P: 'P', C: 'C', K: 'K', W: 'W', yildiz: 'star' };

/** Sayıya çevirir; sayı değilse varsayılan, aksi halde [lo, hi] aralığına kırpar. */
function num(raw, def, lo, hi, int = true) {
    if (raw == null || String(raw).trim() === '') return def;
    let v = Number(raw);
    if (Number.isNaN(v)) return def;
    if (int && Number.isFinite(v)) v = Math.trunc(v);
    return Math.min(hi, Math.max(lo, v));
}

/** @param {string} search  baştaki '?' olabilir veya olmayabilir */
export function parseQuery(search) {
    const q = new URLSearchParams(String(search ?? ''));
    const tur = q.get('tur');
    if (tur === 'petersen') return { type: 'petersen' };
    if (tur === 'ieee' && Object.hasOwn(GRIDS, `ieee${q.get('ag')}`)) return { type: 'grid', id: `ieee${q.get('ag')}` };
    if (tur === 'Kab') return { type: 'Kab', a: num(q.get('a'), 3, 1, 30), b: num(q.get('b'), 3, 1, 30) };
    if (Object.hasOwn(FAMILY_TYPES, tur)) return { type: FAMILY_TYPES[tur], n: num(q.get('n'), 8, 3, 60) };
    return {
        type: 'random',
        n: num(q.get('n'), DEFAULT_RANDOM.n, 4, 60),
        p: num(q.get('p'), DEFAULT_RANDOM.p, 0, 1, false),
        seed: num(q.get('seed'), DEFAULT_RANDOM.seed, -2147483648, 2147483647),
    };
}

/** parseQuery'nin tersi; türle ilgisiz parametre yazmaz. Çizilmiş graf URL'e girmez. */
export function toQuery(f) {
    switch (f.type) {
        case 'P': case 'C': case 'K': case 'W': return `tur=${f.type}&n=${f.n}`;
        case 'star': return `tur=yildiz&n=${f.n}`;
        case 'Kab': return `tur=Kab&a=${f.a}&b=${f.b}`;
        case 'petersen': return 'tur=petersen';
        case 'grid': return `tur=ieee&ag=${f.id.replace('ieee', '')}`;
        case 'random': return `tur=rastgele&n=${f.n}&p=${f.p}&seed=${f.seed}`;
        default: return '';
    }
}
