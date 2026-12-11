// Graf zedelenebilirliği simülatörü: saf modül testleri.
// Kullanım: node tests/js/graph-vuln.mjs  (npm test)
// Yeni testler "Özet" bölümünün üstüne eklenir.
import { readFileSync } from 'node:fs';
import { path, cycle, complete, bipartite, star, wheel, petersen, random, fromFamily, components, edgesOf, isConnected, fromEdges } from '../../src/graph.js';
import { familyValues, familyOptimalX } from '../../src/formulas.js';
import { heuristic, solve, assemble } from '../../src/heuristic.js';
import { layout } from '../../src/layout.js';
import { buildSteps } from '../../src/steps.js';
import { parseQuery, toQuery } from '../../src/query.js';
import * as panel from '../../src/panel.js';
import { GRIDS } from '../../src/grids.js';
import { EXACT_LIMIT, ratio, INF, cmpRatio, ratioText, evaluate, exact } from '../../src/params.js';

let failed = 0;
let total = 0;

const check = (name, cond) => {
    total++;
    if (! cond) {
        failed++;
        console.log(`✗ ${name}`);
    }
};

// Graf çekirdeği
check('P5: 4 kenar', edgesOf(path(5)).length === 4);
check('W6: 7 tepe, 12 kenar', wheel(6).n === 7 && edgesOf(wheel(6)).length === 12);
check('Petersen: 3-düzenli', petersen().adj.every((a) => a.length === 3));
check('K3,4: 12 kenar', edgesOf(bipartite(3, 4)).length === 12);
check('C5: 5 kenar, 2-düzenli', edgesOf(cycle(5)).length === 5 && cycle(5).adj.every((a) => a.length === 2));
check('K5: 10 kenar', edgesOf(complete(5)).length === 10);
check('yıldız(4): 5 tepe, merkez 0 derece 4', star(4).n === 5 && star(4).adj[0].length === 4);
check('fromFamily: aile alanı dolu', fromFamily({ type: 'W', n: 6 }).family.type === 'W' && fromFamily({ type: 'star', n: 4 }).n === 5);
check('fromFamily: Kab', edgesOf(fromFamily({ type: 'Kab', a: 3, b: 4 })).length === 12);
check('rastgele: aynı seed aynı graf', JSON.stringify(edgesOf(random(30, 0.1, 7))) === JSON.stringify(edgesOf(random(30, 0.1, 7))));
check('rastgele: farklı seed farklı graf', JSON.stringify(edgesOf(random(30, 0.1, 7))) !== JSON.stringify(edgesOf(random(30, 0.1, 8))));
check('rastgele p=0 yine bağlı', isConnected(random(50, 0, 1)));
check('rastgele p=0.08 n=50 bağlı', [1, 2, 3, 4, 5].every((s) => isConnected(random(50, 0.08, s))));
const rm = new Uint8Array(7); rm[1] = 1; rm[3] = 1; // P7 − {1,3}
let c = components(path(7), rm);
check('P7−{1,3}: ω=3, m=3', c.omega === 3 && c.m === 3 && c.compOf[1] === -1);
c = components(path(3), new Uint8Array([1, 1, 1]));
check('X = V: ω=0, m=0', c.omega === 0 && c.m === 0);

// Değerlendirme ve kesin çözücü
const fx = JSON.parse(readFileSync(new URL('./fixtures/graph-vuln-families.json', import.meta.url))).rows;
const parseT = (s) => {
    if (s === 'inf') return INF;
    const [p, q = '1'] = s.split('/');
    return ratio(Number(p), Number(q));
};
for (const row of fx) {
    const g = fromFamily({ type: row.family, n: row.n, a: row.a, b: row.b });
    if (g.n > 14) continue; // hız
    const b = exact(g);
    const name = `${row.family}${row.n ?? `${row.a},${row.b}`}`;
    check(`${name} t`, cmpRatio(b.t.value, parseT(row.t)) === 0);
    check(`${name} I`, b.I.value === row.I);
    check(`${name} r`, b.r.value === row.r);
    if (b.t.X) check(`${name} t X tutarlı`, cmpRatio(evaluate(g, b.t.X).t, b.t.value) === 0);
    check(`${name} I X tutarlı`, evaluate(g, b.I.X).I === b.I.value);
    if (b.r.rule !== 'complete') check(`${name} r X tutarlı`, evaluate(g, b.r.X).r === b.r.value);
}
const e = evaluate(path(7), [1, 3]);
check('P7 {1,3}: t=2/3, I=5, r=−2', cmpRatio(e.t, ratio(2, 3)) === 0 && e.I === 5 && e.r === -2);
check('bağlı kalan X: t ve r null', evaluate(cycle(6), [0]).t === null && evaluate(cycle(6), [0]).r === null);
check('X = V: I = n, t/r null', evaluate(path(3), [0, 1, 2]).I === 3 && evaluate(path(3), [0, 1, 2]).r === null);
const dis = fromEdges(4, [[0, 1], [2, 3]]);
check('bağlı değil: t = 0, X = ∅', exact(dis).t.value.p === 0 && exact(dis).t.X.length === 0 && exact(dis).t.rule === 'disconnected');
check('n=1: çökmez', exact(fromEdges(1, [])).t.value === null);
check('n=0: çökmez', exact(fromEdges(0, [])).I.value === 0);
check('K5: r kuralı', exact(complete(5)).r.rule === 'complete' && exact(complete(5)).t.X === null);
check('K5: r = 1−n, X = [0..n−2]', exact(complete(5)).r.value === -4 && exact(complete(5)).r.X.join() === '0,1,2,3');
let threw = false; try { exact(path(EXACT_LIMIT + 1)); } catch { threw = true; }
check('n > EXACT_LIMIT: hata', threw);
check('ratio sadeleştirir, ratioText', ratioText(ratio(6, 8)) === '3/4' && ratioText(ratio(4, 2)) === '2' && ratioText(INF) === '∞');
check('cmpRatio: ∞ en büyük', cmpRatio(INF, ratio(100, 1)) === 1 && cmpRatio(ratio(1, 2), INF) === -1 && cmpRatio(INF, INF) === 0);
check('eşitlikte sözlük sırası: P5 t X = [1]', exact(path(5)).t.X.join() === '1');
let prog = 0, last = 0, mono = true;
exact(path(12), (f) => { prog++; if (f < last) mono = false; last = f; });
check('onProgress: ≤ 65 çağrı, tek yönlü, 1\'e ulaşır', prog > 0 && prog <= 65 && mono && last === 1);

// Aile formülleri ve kaynaklar
for (const row of fx) {
    const f = { type: row.family, n: row.n, a: row.a, b: row.b };
    const v = familyValues(f);
    const name = `${row.family}${row.n ?? `${row.a},${row.b}`}`;
    check(`${name} formül t`, cmpRatio(v.t, parseT(row.t)) === 0);
    check(`${name} formül I`, v.I === row.I);
    check(`${name} formül r`, v.r === row.r);
    for (const prm of ['t', 'I', 'r']) {
        const X = familyOptimalX(f, prm);
        if (X) {
            const ev = evaluate(fromFamily(f), X);
            check(`${name} ${prm} yapısı formülü veriyor`, prm === 't' ? cmpRatio(ev.t, v.t) === 0 : prm === 'I' ? ev.I === v.I : (ev.r ?? 1 - fromFamily(f).n) === v.r);
        }
    }
}
check('C40 I = 12', familyValues({ type: 'C', n: 40 }).I === 12);           // ⌈2√40⌉−1 = 13−1
check('P48 I = 12', familyValues({ type: 'P', n: 48 }).I === 12);           // ⌈2√49⌉−2 = 14−2
check('W40 t = 21/20', cmpRatio(familyValues({ type: 'W', n: 40 }).t, ratio(21, 20)) === 0);
check('kaynaklar', familyValues({ type: 'C', n: 9 }).source.I === 'bagga1992' && familyValues({ type: 'W', n: 9 }).source.r === 'brute' && familyValues({ type: 'petersen' }).source.t === 'chvatal1973' && familyValues({ type: 'P', n: 7 }).source.r === 'li2005' && familyValues({ type: 'Kab', a: 3, b: 5 }).source.t === 'chvatal1973');
check('rastgele için formül yok', familyValues({ type: 'random', n: 30 }) === null);
check('W60 I için X yok → göster kapalı', familyOptimalX({ type: 'W', n: 60 }, 'I') === null);
check('K2: t=∞, I=2, r=−1', (() => { const v = familyValues({ type: 'K', n: 2 }); return cmpRatio(v.t, INF) === 0 && v.I === 2 && v.r === -1; })());
check('W3 → K4 kuralı', familyValues({ type: 'W', n: 3 }).I === 4 && cmpRatio(familyValues({ type: 'W', n: 3 }).t, INF) === 0);
check('P2, C3 → K kuralları', familyValues({ type: 'P', n: 2 }).r === -1 && familyValues({ type: 'C', n: 3 }).r === -2);
check('P1 → null', familyValues({ type: 'P', n: 1 }) === null);
check('Kab a > b yer değiştirir', cmpRatio(familyValues({ type: 'Kab', a: 5, b: 2 }).t, ratio(2, 5)) === 0);
check('Kab a > b: X küçük taraf', familyOptimalX({ type: 'Kab', a: 5, b: 2 }, 't').join() === '5,6');
check('X yapıları: K t yok, W60 t var', familyOptimalX({ type: 'K', n: 6 }, 't') === null && familyOptimalX({ type: 'W', n: 60 }, 't').length === 31);

for (const f of [{ type: 'Kab', a: 5, b: 1 }, { type: 'Kab', a: 1, b: 5 }]) {
    const v = familyValues(f);
    const g = fromFamily(f);
    const ev = (prm) => evaluate(g, familyOptimalX(f, prm));
    check(`Kab(${f.a},${f.b}) yıldız X: t, I, r`, cmpRatio(ev('t').t, v.t) === 0 && ev('I').I === v.I && ev('r').r === v.r);
}
for (const type of ['P', 'C', 'W']) {
    for (let n = 4; n <= 22; n++) {
        const f = { type, n };
        const g = fromFamily(f);
        if (g.n > 22) continue;
        const v = familyValues(f);
        for (const prm of ['t', 'I', 'r']) {
            const X = familyOptimalX(f, prm);
            if (! X) continue;
            const ev = evaluate(g, X);
            check(`${type}${n} ${prm} X optimal`, prm === 't' ? cmpRatio(ev.t, v.t) === 0 : prm === 'I' ? ev.I === v.I : ev.r === v.r);
        }
    }
}

// Numaralama ve fromFamily
check('Petersen adj[5]', JSON.stringify(petersen().adj[5]) === '[0,7,8]');
check('K2,3 adj[0]', JSON.stringify(bipartite(2, 3).adj[0]) === '[2,3,4]');
check('W4 merkez adj', JSON.stringify(wheel(4).adj[4]) === '[0,1,2,3]');
let drawnThrew = false; try { fromFamily({ type: 'drawn' }); } catch { drawnThrew = true; }
check('fromFamily drawn hata', drawnThrew);

// Bağımsız Python kaba kuvvetiyle üretilmiş rastgele graflar
const rnd = JSON.parse(readFileSync(new URL('./fixtures/graph-vuln-random.json', import.meta.url))).rows;
rnd.forEach((row, i) => {
    const b = exact(fromEdges(row.n, row.edges));
    check(`rastgele #${i} t`, cmpRatio(b.t.value, parseT(row.t)) === 0);
    check(`rastgele #${i} I`, b.I.value === row.I);
    check(`rastgele #${i} r`, b.r.value === row.r);
});

// Sezgisel arama
for (const s of [1, 2, 3]) {
    const g = random(14, 0.25, s), ex = exact(g), h = heuristic(g, { budgetMs: 200, seed: s });
    check(`h${s}: t üst sınır`, cmpRatio(h.t.value, ex.t.value) >= 0);
    check(`h${s}: I üst sınır`, h.I.value >= ex.I.value);
    check(`h${s}: r alt sınır`, h.r.value <= ex.r.value);
    check(`h${s}: X değerleri tutarlı`, evaluate(g, h.I.X).I === h.I.value && evaluate(g, h.r.X).r === h.r.value
        && cmpRatio(evaluate(g, h.t.X).t, h.t.value) === 0);
}
const big = random(50, 0.08, 4), t0 = Date.now(), hb = solve(big);
check('n=50: ≤ 3 sn', Date.now() - t0 <= 3000);
check('n=50: yaklaşık', hb.exact === false && hb.bound.r === 'lower' && hb.bound.t === 'upper' && hb.bound.I === 'upper');
check('n=50: X değerleri tutarlı', evaluate(big, hb.I.X).I === hb.I.value && evaluate(big, hb.r.X).r === hb.r.value
    && cmpRatio(evaluate(big, hb.t.X).t, hb.t.value) === 0);
check('C40 sezgisel I formüle yakın', heuristic(cycle(40), { budgetMs: 500 }).I.value <= 14);   // formül 12
check('solve n≤22 kesin', solve(cycle(10)).exact === true);
check('sezgisel K30: tam graf kuralı', (() => {
    const h = heuristic(complete(30), { budgetMs: 50 });
    return h.t.value.q === 0 && h.t.X === null && h.I.value === 30 && h.I.X.length === 0 && h.r.value === -29 && h.r.rule === 'complete' && h.r.X.length === 29;
})());
check('sezgisel ayrık graf: t = 0', (() => {
    const e = [...edgesOf(path(15)), ...edgesOf(path(15)).map(([a, b]) => [a + 15, b + 15])];
    const h = heuristic(fromEdges(30, e), { budgetMs: 50 });
    return h.t.value.p === 0 && h.t.rule === 'disconnected';
})());
check('ilerleme çağrıları ≤ 66', (() => {
    let c = 0, last = 0, mono = true;
    heuristic(cycle(30), { budgetMs: 100 }, (f) => { c++; if (f < last) mono = false; last = f; });
    return c > 1 && c <= 66 && mono && last === 1;
})());

// Yerleşim, adımlar, URL
const inBox = (L) => L.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y) && x >= 24 && x <= 976 && y >= 24 && y <= 616);
const L = layout(random(50, 0.08, 2));
check('yerleşim: kutu içinde', L.length === 50 && inBox(L));
check('yerleşim: deterministik', JSON.stringify(L) === JSON.stringify(layout(random(50, 0.08, 2))));
check('yerleşim: aileler kutu içinde', [path(9), cycle(7), complete(8), bipartite(3, 5), star(6), wheel(8), petersen(), fromEdges(5, [[0,1],[1,2]])]
    .every((g) => { const l = layout(g); return l.length === g.n && inBox(l); }));
check('yerleşim: çark merkezi ortada', (() => { const l = layout(wheel(8)); return l[8].x === 500 && l[8].y === 320; })());
check('yerleşim: yol doğru üzerinde', new Set(layout(path(9)).map((q) => q.y)).size === 1);
check('yerleşim: Kab iki sütun', (() => { const l = layout(bipartite(3, 4)); return l[0].x === l[2].x && l[3].x === l[6].x && l[0].x < l[3].x; })());
check('yerleşim: tepeler çakışmıyor', (() => { const l = layout(random(30, 0.1, 5)); return l.every((a, i) => l.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > 1)); })());

// Projeksiyonda okunurluk: n = 50 rastgele grafta tepeler (yarıçap 13 + hale 7 → çap 40) üst üste binmesin.
const minGap = (l) => { let d = Infinity; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) d = Math.min(d, Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y)); return d; };
check('yerleşim: G(50, 0.08, 2) en küçük aralık ≥ 40 px', minGap(L) >= 40);
check('yerleşim: G(50, 0.08) tohum 1–5 aralık ≥ 40 px', [1, 2, 3, 4, 5].every((s) => minGap(layout(random(50, 0.08, s))) >= 40));
check('yerleşim: G(60, 0.05) aralık ≥ 40 px ve kutu içinde', (() => { const l = layout(random(60, 0.05, 3)); return minGap(l) >= 40 && inBox(l); })());

const k33 = bipartite(3, 3), st = buildSteps(k33, exact(k33));
check('adımlar: Σ(|X|+2)', st.length === ['t','I','r'].reduce((s, p) => s + exact(k33)[p].X.length + 2, 0));
check('adımlar: birikimli X', st.filter(s => s.param === 'I' && s.kind === 'remove').at(-1).X.length === exact(k33).I.X.length);
check('adımlar: X artan sırada', (() => { const r = st.filter(s => s.param === 'I' && s.kind === 'remove'); return r.every((s, i) => s.X.length === i + 1 && s.vertex === s.X[i]); })());
check('adımlar: sıra parametresi', buildSteps(k33, exact(k33), ['r', 't', 'I'])[0].param === 'r');
const k4s = buildSteps(complete(4), exact(complete(4)));
check('K4 t: tek "none" adımı', k4s.filter(s => s.param === 't').length === 1 && k4s[0].kind === 'none');
check('none adımı biçimi', JSON.stringify(k4s[0]) === JSON.stringify({ param: 't', X: [], kind: 'none' }));
const ds = buildSteps(fromEdges(4, [[0,1],[2,3]]), exact(fromEdges(4, [[0,1],[2,3]])));
check('boş X: intro + summary', ds.filter(s => s.param === 't').map(s => s.kind).join() === 'intro,summary');
check('n<2: none', buildSteps(path(1), exact(path(1))).filter((s) => s.kind === 'none').length >= 1);
check('URL: n sınırı', parseQuery('?tur=rastgele&n=500&p=-1&seed=3').n === 60 && parseQuery('?tur=rastgele&n=500&p=-1&seed=3').p === 0);
check('URL: bilinmeyen tür', parseQuery('?tur=xyz').type === 'random');
check('URL: gidiş-dönüş', parseQuery(toQuery({ type: 'Kab', a: 3, b: 5 })).b === 5);
check('URL: ? olmadan, varsayılanlar', (() => { const f = parseQuery('tur=rastgele'); return f.n === 16 && f.p === 0.2 && f.seed === 1; })());
check('URL: sonsuz n üst sınıra kırpılır', parseQuery('?tur=C&n=1e999').n === 60 && parseQuery('?tur=rastgele&n=Infinity').n === 60);
check('URL: aile n aralığı', parseQuery('?tur=C&n=1').n === 3 && parseQuery('?tur=P&n=99').n === 60 && parseQuery('?tur=rastgele&n=2').n === 4);
check('URL: yildiz → star', parseQuery('?tur=yildiz&n=7').type === 'star' && toQuery({ type: 'star', n: 7 }) === 'tur=yildiz&n=7');
check('URL: Kab sınır/varsayılan', (() => { const f = parseQuery('?tur=Kab&a=0&b=abc'); return f.a === 1 && f.b === 3; })());
check('URL: seed tam sayı', parseQuery('?tur=rastgele&seed=4.7').seed === 4 && parseQuery('?tur=rastgele&seed=x').seed === 1);
check('URL: petersen alakasız parametre yok', toQuery({ type: 'petersen' }) === 'tur=petersen' && parseQuery('?tur=petersen&n=9').type === 'petersen');
check('URL: Kab n yazmaz', toQuery({ type: 'Kab', a: 2, b: 4 }) === 'tur=Kab&a=2&b=4');
check('URL: rastgele gidiş-dönüş', (() => { const f = { type: 'random', n: 30, p: 0.15, seed: 9 }; return JSON.stringify(parseQuery(toQuery(f))) === JSON.stringify(f) && toQuery(f) === 'tur=rastgele&n=30&p=0.15&seed=9'; })());
check('URL: çizilmiş graf için tur yok', toQuery({ type: 'drawn' }) === '');

// Panel metinleri (saf)
const UI = { too_small: 'graf çok küçük', all_removed: 'tüm tepeler silindi', undefined: 'tanımsız (graf bağlı)', infinite: '∞ (ayırıcı küme yok)',
    not_found: 'bulunamadı', upper: '≤ üst sınır', lower: '≥ alt sınır', seed: 'Tohum', vertices: 'tepe', edges: 'kenar', drawn: 'Çizilen graf' };
const view = (gr, best, X = [], extra = {}) => {
    const es = edgesOf(gr);
    return { ui: UI, locale: 'tr', X, best, cur: evaluate(gr, X),
        graph: { n: gr.n, m: es.length, complete: gr.n >= 2 && es.length === gr.n * (gr.n - 1) / 2, connected: isConnected(gr) }, ...extra };
};
const k5v = view(complete(5), { t: { value: INF, X: null }, I: { value: 5, X: [] }, r: { value: -4, X: [0, 1, 2, 3], rule: 'complete' }, exact: true });
check('panel: K5 t → ∞ metni', panel.bestText('t', k5v) === '∞ (ayırıcı küme yok)');
check('panel: K5 r → −4, Kₙ kuralı, göster yok', panel.bestText('r', k5v) === '−4' && panel.knRule('r', k5v) && panel.bestX('r', k5v) === null && panel.bestX('t', k5v) === null);
const c30 = cycle(30), hv = view(c30, { t: { value: INF, X: null }, I: { value: 11, X: [0] }, r: { value: -29, X: [0], rule: 'complete' }, exact: false, bound: { t: 'upper', I: 'upper', r: 'lower' } });
check('panel: sezgisel t X null (tam graf değil) → bulunamadı', panel.bestText('t', hv) === 'bulunamadı' && panel.notFound('t', hv) && panel.bestX('t', hv) === null);
check('panel: sezgisel r kuralı tam graf dışında → bulunamadı', panel.bestText('r', hv) === 'bulunamadı');
check('panel: yaklaşık sınır etiketleri', panel.approximate(hv) && panel.boundText('t', hv) === '≤ üst sınır' && panel.boundText('r', hv) === '≥ alt sınır');
const p5 = view(path(5), null, [0]);
check('panel: ω = 1 → t ve r tanımsız', p5.cur.omega === 1 && panel.nowText('t', p5) === 'tanımsız (graf bağlı)' && panel.nowText('r', p5) === 'tanımsız (graf bağlı)' && panel.nowUndefined('t', p5));
check('panel: I her zaman tanımlı', panel.nowText('I', p5) === '1 + 4 = 5' && ! panel.nowUndefined('I', p5));
const p7 = view(path(7), null, [1, 3]);
check('panel: P7−{1,3} değerleri', panel.nowText('t', p7) === '2/3 ≈ 0,67' && panel.nowText('r', p7) === '3 − 2 − 3 = −2');
check('panel: tüm tepeler silindi', panel.nowText('t', view(path(3), null, [0, 1, 2])) === 'tüm tepeler silindi');
check('panel: n < 2 → graf çok küçük', panel.nowText('I', view(path(1), null)) === 'graf çok küçük' && panel.bestText('t', view(path(1), null)) === 'graf çok küçük');
check('panel: t 4/3 ondalık', panel.bestText('t', view(wheel(6), { t: { value: ratio(4, 3), X: [0] }, I: { value: 5, X: [] }, r: { value: -2, X: [] }, exact: true })) === '4/3 ≈ 1,33');
check('panel: aile adı graf başlığında', panel.graphName({ type: 'W', n: 4 }, view(wheel(4), null, [], { ui: { ...UI, family: { W: { name: 'Tekerlek graf' } } } })) === 'W₄ · Tekerlek graf — 5 tepe, 8 kenar');
check('panel: çizilen graf adı', panel.graphName({ type: 'drawn' }, view(fromEdges(3, [[0, 1]]), null)) === 'Çizilen graf — 3 tepe, 1 kenar');
check('panel: adım metni', panel.stepText({ param: 'I', X: [0, 2], kind: 'remove', vertex: 2 }, { remove: ':v. tepe silindi. X = :x' }, 'I(G)') === '2. tepe silindi. X = {0, 2}');

// Son inceleme düzeltmeleri
check('query: seed int32 aralığına kırpılır', parseQuery('seed=9007199254740991').seed === 2147483647 && parseQuery('seed=-9007199254740991').seed === -2147483648 && parseQuery('seed=123').seed === 123);
{
    const g = path(30);
    const a = assemble(g, { t: null, I: [1], r: [1, 3] }, [1]);
    check('assemble: t yok, r var → r korunur, t bulunamadı', a.t.value === null && a.t.X === null && a.r.X.join() === '1,3' && a.r.value === evaluate(g, [1, 3]).r);
    const b = assemble(g, { t: [1], I: [1], r: null }, [1]);
    check('assemble: r yok, t var → throw yok, r değeri null', b.r.value === null && b.r.X === null && b.t.X.join() === '1');
    const k = assemble(complete(6), { t: null, I: [], r: null }, []);
    check('assemble: tam graf → ∞ ve 1−n kuralı', k.t.value.q === 0 && k.r.value === -5 && k.r.rule === 'complete');
    const v = view(g, b, []);
    check('panel: r değeri null → bulunamadı', panel.bestText('r', v) === 'bulunamadı' && panel.notFound('r', v) && panel.bestX('r', v) === null);
    const h = heuristic(random(30, 0.2, 7), { budgetMs: 1, seed: 3 });
    check('heuristic: küçük bütçede de çökmez', h.t && h.r && h.I);
}
{
    const dg = view(fromEdges(30, [[0, 1], [2, 3]]), { t: { value: ratio(0, 28), X: [], rule: 'disconnected' }, I: { value: 2, X: [0], rule: 'disconnected' }, r: { value: 3, X: [], rule: 'disconnected' }, exact: false, bound: { t: 'upper', I: 'upper', r: 'lower' } });
    check('panel: bağlı olmayan grafta t kesin, I yaklaşık', ! panel.paramApproximate('t', dg) && panel.boundText('t', dg) === '' && panel.paramApproximate('I', dg));
}
check('panel: yaklaşık özet metni', panel.stepText({ param: 't', X: [], kind: 'summary' }, { summary: 'a', summary_approx: 'b' }, 't(G)', true) === 'b' && panel.stepText({ param: 't', X: [], kind: 'summary' }, { summary: 'a', summary_approx: 'b' }, 't(G)') === 'a');
const famChecks = [];
for (const type of ['P', 'C', 'W']) for (let n = 4; n <= 60; n++) famChecks.push({ type, n });
for (let n = 2; n <= 60; n++) { famChecks.push({ type: 'star', n }); famChecks.push({ type: 'K', n }); }
for (let a = 1; a <= 30; a += 3) for (let b = 1; a + b <= 60 && b <= 30; b += 4) famChecks.push({ type: 'Kab', a, b }, { type: 'Kab', a: b, b: a });
for (const f of famChecks) {
    const v = familyValues(f);
    if (! v) continue;
    const g = fromFamily(f);
    for (const prm of ['t', 'I', 'r']) {
        const X = familyOptimalX(f, prm);
        if (! X) continue;
        const ev = evaluate(g, X);
        const ok = prm === 't' ? cmpRatio(ev.t, v.t) === 0 : prm === 'I' ? ev.I === v.I : (ev.r ?? 1 - g.n) === v.r;
        check(`aile X ${f.type}${f.n ?? `${f.a},${f.b}`} ${prm}`, ok);
    }
}

// IEEE şebekeleri (MATPOWER case dosyaları; paralel hatlar tek kenar)
const gridSizes = { ieee14: [14, 20], ieee30: [30, 41], ieee39: [39, 46], ieee57: [57, 78] };
for (const [id, [n, m]] of Object.entries(gridSizes)) {
    const gr = fromFamily({ type: 'grid', id });
    check(`${id}: ${n} tepe, ${m} kenar`, gr.n === n && edgesOf(gr).length === m && GRIDS[id].edges.length === m);
    check(`${id}: bağlı, döngü yok`, isConnected(gr) && gr.adj.every((a, v) => ! a.includes(v)));
    check(`${id}: URL gidiş-dönüş`, (() => { const f = parseQuery(toQuery({ type: 'grid', id })); return f.type === 'grid' && f.id === id; })());
    check(`${id}: yerleşim kutu içinde`, layout(gr).every((p) => p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 640));
}
check('URL: bilinmeyen şebeke rastgele graf', parseQuery('?tur=ieee&ag=999').type === 'random');
// IEEE 14 kesin değerleri, tests/python/graph_vuln_bruteforce.py ile bağımsız hesaplandı
const b14 = exact(fromFamily({ type: 'grid', id: 'ieee14' }));
check('ieee14: t = 1/2, I = 7, r = −1', cmpRatio(b14.t.value, ratio(1, 2)) === 0 && b14.I.value === 7 && b14.r.value === -1);
check('bara numarası: xText kaydırma', panel.xText([0, 6], 1) === '{1, 7}' && panel.xText([], 1) === '∅');
check('bara numarası: adım metni', panel.stepText({ param: 't', X: [6], kind: 'remove', vertex: 6 }, { remove: ':v. tepe silindi. X = :x' }, 't(G)', false, 1) === '7. tepe silindi. X = {7}');

// Özet (yeni testler bunun üstüne eklenir)
console.log(`${total - failed}/${total} graf zedelenebilirliği kontrolü geçti`);
process.exit(failed ? 1 : 0);
