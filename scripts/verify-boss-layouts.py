"""Verify the two offline geometry certificates using only givens and clues.

Run from the repository root with npm dependencies and ortools 9.15 installed.
The check is deliberately separate from builds and the in-game hint worker.
"""
import itertools
import json
from pathlib import Path
import subprocess

from ortools.sat.python import cp_model as cp

CELLS = range(81)
ADJ = [{j for j in CELLS if abs(i // 9 - j // 9) + abs(i % 9 - j % 9) == 1}
       for i in CELLS]


def puzzle(name):
    script = """
    import {readScl} from './scripts/read-scl.mjs';
    import fs from 'node:fs';
    const {data}=readScl(fs.readFileSync(process.argv[1],'utf8').trim());
    console.log(JSON.stringify({cells:data.cells,cages:data.cages}));
    """
    root = Path("public/puzzles")
    clues = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script, str(root / (name + ".scl"))]))
    rules = json.loads((root / "hint-constraints" / (name + ".json")).read_text())["constraints"]
    model = cp.CpModel()
    digits = [model.new_int_var(1, 9, "digit") for _ in CELLS]
    for i, cell in enumerate(itertools.chain.from_iterable(clues["cells"])):
        if "value" in cell:
            model.add(digits[i] == int(cell["value"]))
    for i in range(9):
        model.add_all_different(digits[i::9])
        model.add_all_different(digits[i * 9:i * 9 + 9])
    return model, digits, rules, clues["cages"]


def unique(model, choices, expected):
    solver = cp.CpSolver()
    solver.parameters.num_search_workers = 4
    solver.parameters.max_time_in_seconds = 180
    status = solver.solve(model)
    if status != cp.OPTIMAL:
        raise RuntimeError(solver.status_name(status))
    selected = [solver.value(x) for x in choices]
    if selected != expected:
        raise ValueError("Computed layout differs from the bundled certificate")
    model.add_bool_or([~x if v else x for x, v in zip(choices, selected)])
    if solver.solve(model) != cp.INFEASIBLE:
        raise ValueError("Could not prove layout uniqueness")


def verify_cave():
    m, d, rules, cages = puzzle("boss-84lyno986x")
    layout = rules[1]
    walls, lamps, roots = [[m.new_bool_var(name) for _ in CELLS]
                           for name in ("wall", "lamp", "root")]
    rank = [m.new_int_var(0, 80, "distance") for _ in CELLS]

    def conjunction(xs):
        flag = m.new_bool_var("all")
        m.add_bool_and(xs).only_enforce_if(flag)
        m.add_bool_or([~x for x in xs]).only_enforce_if(~flag)
        return flag

    for k in range(9):
        m.add_all_different([d[k // 3 * 27 + k % 3 * 3 + j // 3 * 9 + j % 3] for j in range(9)])
    marked = sorted(9 * y + x for cage in cages for y, x in cage["cells"])
    if marked != layout["cells"]:
        raise ValueError("Incorrect cage transcription")
    for i in marked:
        m.add(walls[i] == 1)
        m.add(sum(lamps[j] for j in ADJ[i]) == d[i])
    m.add_exactly_one(roots)
    for i in CELLS:
        m.add(walls[i] + lamps[i] <= 1)
        m.add_implication(roots[i], ~walls[i])
        m.add_bool_or([walls[i], *roots[:i + 1]])
        # Every open cell descends to one root. Every wall descends to an edge.
        parents = [roots[i]]
        if len(ADJ[i]) < 4:
            parents.append(walls[i])
        for j in ADJ[i]:
            parent = m.new_bool_var("parent")
            m.add(walls[i] == walls[j]).only_enforce_if(parent)
            m.add(rank[j] < rank[i]).only_enforce_if(parent)
            parents.append(parent)
        m.add_bool_or(parents)
        lit, visible = [walls[i], lamps[i]], [~walls[i]]
        for step in (-9, -1, 1, 9):
            ray, j = [], i + step
            while j in ADJ[j - step]:
                light = conjunction([lamps[j], *ray])
                m.add(lamps[i] + light <= 1)
                lit.append(light)
                ray.append(~walls[j])
                visible.append(conjunction(ray))
                j += step
        m.add_bool_or(lit)
        m.add(sum(visible) == d[i]).only_enforce_if(lamps[i])
    unique(m, walls + lamps, [i in layout[k] for k in ("walls", "lamps") for i in CELLS])
    print("Unique cave walls and lamps")


def regions(rules, crossing, start):
    """Grow connected nine-cell sets, rejecting splits of same-region clues."""
    together = [{i} for i in CELLS]
    apart = [set() for _ in CELLS]
    for rule in rules:
        cells = rule["cells"]
        if rule["type"] == crossing:
            for a, b in zip(cells, cells[1:]):
                apart[a].add(b)
                apart[b].add(a)
        else:
            group = set.union(*(together[i] for i in cells))
            for i in group:
                together[i] = group

    def grow(group, frontier, excluded):
        if len(group) == 9:
            if all(together[i] <= group for i in group):
                yield tuple(sorted(group))
            return
        while frontier:
            i = frontier.pop()
            if not (together[i] & excluded or apart[i] & group):
                yield from grow(group | {i}, frontier | (ADJ[i] - group - excluded), excluded.copy())
            excluded.add(i)

    yield from grow(set(), {start}, set(range(start)) if crossing == "whisper" else set())


def verify_chaos():
    m, d, (_, layout, *rules), _ = puzzle("boss-mtrhhm8g95")
    # Crossing dots leave R8C1 without a possible region. Crossing zippers
    # likewise strand R8C8. Enumerate every region containing that witness.
    for crossing, witness in (("kropki", 63), ("zipline", 70)):
        if next(regions(rules, crossing, witness), None) is not None:
            raise ValueError("Crossing family not established")
    if layout["cross"] != "whisper":
        raise ValueError("Wrong crossing family")
    for rule in rules:
        cells = [d[i] for i in rule["cells"]]
        if rule["type"] == "zipline":
            mid = len(cells) // 2
            for k in range(mid):
                m.add(cells[k] + cells[-1-k] == cells[mid])
        else:
            for a, b in zip(cells, cells[1:]):
                m.add_allowed_assignments([a, b], [
                    (x, y) for x, y in itertools.product(range(1, 10), repeat=2)
                    if (abs(x-y) >= 5 if rule["type"] == "whisper" else max(x,y) == 2*min(x,y))])
    groups = [g for i in CELLS for g in regions(rules, "whisper", i)]
    chosen = [m.new_bool_var("region") for _ in groups]
    containing = [[] for _ in CELLS]
    pairs = {}
    for g, flag in zip(groups, chosen):
        for i in g:
            containing[i].append(flag)
        for i, j in itertools.combinations(g, 2):
            if i // 9 != j // 9 and i % 9 != j % 9:
                pairs.setdefault((i, j), []).append(flag)
    for flags in containing:
        m.add_exactly_one(flags)
    for (i, j), flags in pairs.items():
        different = m.new_bool_var("different")
        m.add(d[i] != d[j]).only_enforce_if(different)
        m.add(sum(flags) <= different)
    expected = {tuple(sorted(g)) for g in layout["groups"]}
    unique(m, chosen, [g in expected for g in groups])
    print("Unique chaos regions and crossing family")


if __name__ == "__main__":
    verify_cave()
    verify_chaos()
