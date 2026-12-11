"""Graf zedelenebilirliği: bağımsız kaba kuvvet doğrulaması.

Toughness t(G), integrity I(G) ve rupture degree r(G) tanımları doğrudan uygulanır:
tüm X ⊆ V(G) altkümeleri denenir. Kod, JavaScript çözücüsünden
(src/) bağımsız yazılmıştır; JavaScript testleri bu betiğin
ürettiği değerleri doğruluk kaynağı olarak kullanır.

Tanımlar (ω: bileşen sayısı, m: en büyük bileşenin tepe sayısı):
    t(G) = min |X| / ω(G−X)            , ω(G−X) > 1   (Chvátal, 1973)
    I(G) = min |X| + m(G−X)            , X = ∅ dahil  (Barefoot, Entringer, Swart, 1987)
    r(G) = max ω(G−X) − |X| − m(G−X)   , ω(G−X) > 1   (Li, Zhang, Li, 2005)
    Kurallar: t(Kₙ) = ∞, r(Kₙ) = 1 − n.

Yalnızca standart kütüphane kullanır.

Kullanım (proje kökünden):
    python3 tests/python/graph_vuln_bruteforce.py            # test verisini yeniden hesaplayıp karşılaştırır
    python3 tests/python/graph_vuln_bruteforce.py --write    # aile test verisini baştan üretir

Test verileri:
    tests/js/fixtures/graph-vuln-families.json   hazır aileler (P, C, K, yıldız, Kab, W, Petersen)
    tests/js/fixtures/graph-vuln-random.json     15–19 tepeli rastgele graflar (kenar listesiyle)
"""

import json
import sys
from fractions import Fraction
from math import inf
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FAMILIES = ROOT / "tests/js/fixtures/graph-vuln-families.json"
RANDOM = ROOT / "tests/js/fixtures/graph-vuln-random.json"


# ---------------------------------------------------------------- hesap

def components(n, adj, removed):
    """Silinmeyen tepelerin bileşen boyutları (derinlik öncelikli arama)."""
    seen, sizes = set(removed), []
    for start in range(n):
        if start in seen:
            continue
        stack, size = [start], 0
        seen.add(start)
        while stack:
            u = stack.pop()
            size += 1
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        sizes.append(size)
    return sizes


def params(n, edges):
    """(t, I, r) — t bir Fraction ya da inf."""
    adj = [[] for _ in range(n)]
    for a, b in edges:
        adj[a].append(b)
        adj[b].append(a)
    t, I, r = inf, inf, None
    for mask in range(1 << n):
        X = [i for i in range(n) if mask >> i & 1]
        sizes = components(n, adj, X)
        omega, m = len(sizes), max(sizes, default=0)
        I = min(I, len(X) + m)
        if omega > 1:
            t = min(t, Fraction(len(X), omega))
            value = omega - len(X) - m
            r = value if r is None else max(r, value)
    if r is None:  # ayırıcı küme yok: tam graf kuralı
        r = 1 - n
    return t, I, r


def ratio_text(t):
    """Test verisindeki biçim: "p/q" (tam sayılar da "1/1") ya da "inf"."""
    if t == inf:
        return "inf"
    return f"{t.numerator}/{t.denominator}"


# ---------------------------------------------------------------- graf aileleri
# Tepe numaralama sitedeki graph.js ile aynıdır.

def path(n):
    return n, [(i, i + 1) for i in range(n - 1)]


def cycle(n):
    return n, [(i, (i + 1) % n) for i in range(n)]


def complete(n):
    return n, [(i, j) for i in range(n) for j in range(i + 1, n)]


def bipartite(a, b):  # A tarafı 0..a−1, B tarafı a..a+b−1
    return a + b, [(i, a + j) for i in range(a) for j in range(b)]


def wheel(n):  # jant 0..n−1, merkez n
    return n + 1, [(i, (i + 1) % n) for i in range(n)] + [(i, n) for i in range(n)]


def petersen():  # dış beşgen 0–4, iç yıldız 5–9, kollar i ~ i+5
    return 10, ([(i, (i + 1) % 5) for i in range(5)]
                + [(5 + i, 5 + (i + 2) % 5) for i in range(5)]
                + [(i, i + 5) for i in range(5)])


def family_cases():
    """Test verisindeki aile örnekleri: (satır anahtarları, graf)."""
    for n in range(3, 13):
        yield {"family": "P", "n": n}, path(n)
    for n in range(4, 13):
        yield {"family": "C", "n": n}, cycle(n)
    for n in range(2, 10):
        yield {"family": "K", "n": n}, complete(n)
    for b in range(2, 11):
        yield {"family": "star", "n": b}, bipartite(1, b)
    for a in range(2, 6):
        for b in range(a, 12):
            if a + b <= 12:
                yield {"family": "Kab", "a": a, "b": b}, bipartite(a, b)
    for n in range(4, 12):
        yield {"family": "W", "n": n}, wheel(n)
    yield {"family": "petersen"}, petersen()


def row_of(keys, graph):
    t, I, r = params(*graph)
    return {**keys, "t": ratio_text(t), "I": I, "r": r}


# ---------------------------------------------------------------- komutlar

def write_families():
    rows = [row_of(keys, graph) for keys, graph in family_cases()]
    note = ("Tanim dogrudan uygulanarak kaba kuvvetle hesaplandi (tum X altkumeleri). "
            "Uretici: tests/python/graph_vuln_bruteforce.py")
    FAMILIES.write_text(json.dumps({"_note": note, "rows": rows}, ensure_ascii=False, indent=1) + "\n")
    print(f"{len(rows)} aile örneği yazıldı: {FAMILIES.relative_to(ROOT)}")


def check():
    failed = total = 0

    expected = {json.dumps({k: v for k, v in row.items() if k not in ("t", "I", "r")}, sort_keys=True): row
                for row in json.loads(FAMILIES.read_text())["rows"]}
    for keys, graph in family_cases():
        total += 1
        got = row_of(keys, graph)
        want = expected.get(json.dumps(keys, sort_keys=True))
        if want != got:
            failed += 1
            print(f"✗ {keys}: beklenen {want}, hesaplanan {got}")

    for row in json.loads(RANDOM.read_text())["rows"]:
        total += 1
        t, I, r = params(row["n"], [tuple(e) for e in row["edges"]])
        got = (ratio_text(t), I, r)
        if got != (row["t"], row["I"], row["r"]):
            failed += 1
            print(f"✗ rastgele n={row['n']}: beklenen {(row['t'], row['I'], row['r'])}, hesaplanan {got}")

    print(f"{total - failed}/{total} örnek test verisiyle aynı")
    return 1 if failed else 0


if __name__ == "__main__":
    if "--write" in sys.argv[1:]:
        write_families()
    else:
        sys.exit(check())
