// Elle ilerletilen adım adım gösterim dizisi.

/**
 * Her parametre için: intro, X'in her tepesi için bir remove (X birikimli, artan sırada), summary.
 * Optimumun X'i yoksa (Kₙ'de t, n < 2) tek bir 'none' adımı.
 * @param {import('./graph.js').Graph} g
 * @param {{t:object,I:object,r:object}} best
 * @returns {{param:string, X:number[], kind:'intro'|'remove'|'summary'|'none', vertex?:number}[]}
 */
export function buildSteps(g, best, order = ['t', 'I', 'r']) {
    const steps = [];
    for (const param of order) {
        const opt = best[param];
        if (!opt || opt.X == null || opt.value == null) {
            steps.push({ param, X: [], kind: 'none' });
            continue;
        }
        const X = [...opt.X].sort((a, b) => a - b);
        steps.push({ param, X: [], kind: 'intro' });
        X.forEach((vertex, i) => steps.push({ param, X: X.slice(0, i + 1), kind: 'remove', vertex }));
        steps.push({ param, X: [...X], kind: 'summary' });
    }
    return steps;
}
