// Graf zedelenebilirliği: hesabı arka planda çalıştıran ES modül Worker'ı.
// Gelen: { id, n, edges }. Giden (hepsi gelen id'yi taşır):
//   { id, type: 'progress', fraction }  hesap sürerken
//   { id, type: 'result', best }        bitince
//   { id, type: 'error', message }      fromEdges veya solve hata verirse
import { fromEdges } from './graph.js';
import { solve } from './heuristic.js';

self.onmessage = ({ data: { id, n, edges } }) => {
    try {
        const g = fromEdges(n, edges);
        const best = solve(g, (fraction) => self.postMessage({ id, type: 'progress', fraction }));
        self.postMessage({ id, type: 'result', best });
    } catch (e) {
        self.postMessage({ id, type: 'error', message: String(e && e.message ? e.message : e) });
    }
};
