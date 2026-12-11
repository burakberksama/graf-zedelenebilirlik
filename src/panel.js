// Graf zedelenebilirliği: sağ panelin metinleri (saf; DOM ve Alpine'dan bağımsız).
// Her işlev bir görünüm durumu alır: s = { ui, sources?, names?, locale, graph, best, cur, X }
//   graph: { n, m, complete, connected } özeti, best: Best (+ source, bound), cur: evaluate(g, X).
import { cmpRatio } from './params.js';

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (x) => String(x).replace(/\d/g, (d) => SUB[d]);
export const minus = (v) => (v < 0 ? `−${-v}` : String(v));

/** Ondalık karşılık: tam ise "= 1,5", yuvarlanmışsa "≈ 1,33". */
export function dec(v, locale = 'tr') {
    const s = v.toLocaleString(locale, { maximumFractionDigits: 2 });
    return Math.abs(Math.round(v * 100) / 100 - v) < 1e-12 ? `= ${s}` : `≈ ${s}`;
}

export const allRemoved = (s) => !! s.graph && s.graph.n > 0 && s.X.length === s.graph.n;
export const tooSmall = (s) => !! s.graph && s.graph.n < 2;
// Tam grafta sonuç kural gereği kesindir (sezgisel arama çalışmış olsa bile)
export const approximate = (s) => !! s.best && ! s.best.exact && ! s.graph?.complete;

/** base: gösterilen tepe numarasının kaydırması (IEEE şebekelerinde bara = tepe + 1). */
export const xText = (X, base = 0) => (X.length ? `{${X.map((v) => v + base).join(', ')}}` : '∅');

/** O anki X için formül, sayılar yerine konmuş hâlde. */
export function nowText(p, s) {
    const c = s.cur;
    if (! c || tooSmall(s)) return s.ui.too_small;
    if (p === 'I') return `${c.k} + ${c.m} = ${c.I}`;
    if (allRemoved(s)) return s.ui.all_removed;
    if (c.omega <= 1) return s.ui.undefined;
    if (p === 't') return `${c.k}/${c.omega} ${dec(c.k / c.omega, s.locale)}`;
    return `${c.omega} − ${c.k} − ${c.m} = ${minus(c.r)}`;
}

export function nowUndefined(p, s) {
    const c = s.cur;
    return p !== 'I' && (! c || tooSmall(s) || c.omega <= 1);
}

/** Sezgisel arama t için küme bulamadıysa (tam graf değilken) ∞ gösterilmez. */
export function notFound(p, s) {
    const b = s.best?.[p];
    if (! b || s.graph?.complete || p === 'I' || tooSmall(s)) return false;
    if (b.value == null) return true;
    if (p === 't') return b.value.q === 0;
    return b.rule === 'complete';
}

/** Gösterilebilir en iyi X; bilinmiyorsa ya da geçersizse null. */
export function bestX(p, s) {
    const b = s.best?.[p];
    // rule 'complete' (Kₙ kuralı): X = n−1 tepe ω = 1 bırakır, gösterilecek ayırıcı küme yok
    if (! b || ! b.X || b.rule === 'complete' || notFound(p, s)) return null;
    return b.X;
}

export function bestText(p, s) {
    const b = s.best?.[p];
    if (! b || (b.value == null && tooSmall(s))) return tooSmall(s) ? s.ui.too_small : '—';
    if (notFound(p, s)) return s.ui.not_found;
    if (b.value == null) return '—';
    if (p === 't') {
        const { p: a, q } = b.value;
        if (q === 0) return s.ui.infinite;
        return q === 1 ? String(a) : `${a}/${q} ${dec(a / q, s.locale)}`;
    }
    return minus(b.value);
}

/** Parametre kesin mi? Bağlı olmayan grafta t = 0 kuraldır (sezgisel olsa bile). */
export const paramApproximate = (p, s) => approximate(s) && ! (p === 't' && s.best?.t?.rule === 'disconnected');

export function boundText(p, s) {
    if (! paramApproximate(p, s)) return '';
    return s.best.bound?.[p] === 'lower' ? s.ui.lower : s.ui.upper;
}

export function sourceText(p, s) {
    const key = s.best?.source?.[p];
    return key ? s.sources?.[key] ?? key : '';
}

/** O anki X en iyi değere ulaştı mı? */
export function reached(p, s) {
    const b = s.best?.[p];
    const c = s.cur;
    if (! b || b.value == null || ! c || notFound(p, s)) return false;
    if (p === 't') return c.t !== null && b.value.q !== 0 && cmpRatio(c.t, b.value) === 0;
    if (p === 'r') return c.r !== null && c.r === b.value;
    return c.I === b.value;
}

export const knRule = (p, s) => p === 'r' && !! s.graph?.complete && s.best?.r?.rule === 'complete';
export const liNote = (p, s) => p === 'r' && !! s.graph && ! s.graph.connected;

/** Başlık: "C₄₀ — 40 tepe, 40 kenar". */
export function graphName(f, s) {
    if (! f || ! s.graph) return '';
    const name = {
        random: () => `G(${f.n}, ${Number(f.p).toLocaleString(s.locale, { maximumFractionDigits: 2 })}) · ${s.ui.seed.toLowerCase()} ${f.seed}`,
        P: () => `P${sub(f.n)}`,
        C: () => `C${sub(f.n)}`,
        K: () => `K${sub(f.n)}`,
        W: () => `W${sub(f.n)}`,
        star: () => `K${sub(1)},${sub(f.n)}`,
        Kab: () => `K${sub(f.a)},${sub(f.b)}`,
        petersen: () => 'Petersen',
        grid: () => s.ui.grids?.[f.id]?.name ?? f.id,
        drawn: () => s.ui.drawn,
    }[f.type]?.() ?? 'G';
    const fam = s.ui.family?.[f.type]?.name;
    return `${name}${fam ? ` · ${fam}` : ''} — ${s.graph.n} ${s.ui.vertices}, ${s.graph.m} ${s.ui.edges}`;
}

/**
 * Adım adım gösterimde bir adımın açıklaması.
 * @param {{param:string, X:number[], kind:string, vertex?:number}} step
 * @param {Record<string,string>} texts  lang graph.steps
 * @param {string} symbol  parametre simgesi, ör. "t(G)"
 */
export function stepText(step, texts, symbol, approx = false, base = 0) {
    if (! step) return '';
    const text = step.kind === 'summary' && approx && texts.summary_approx ? texts.summary_approx : texts[step.kind];
    return text
        .replace(':param', symbol)
        .replace(':v', step.vertex == null ? '' : String(step.vertex + base))
        .replace(':x', xText(step.X, base));
}
