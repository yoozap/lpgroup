# -*- coding: utf-8 -*-
"""Is every piece of furniture where a designer would put it? (Blender)

    Blender -b -P tools/furnplace.py -- [--levels L03,L06] [--furn DIR] [--json OUT] [--list N]

Loads each storey AS BUILT (web/interior/<LEVEL>.glb) and its furniture
(<furn>/<LEVEL>.glb) into one scene and judges every piece of all 191 flats
and the offices against the real geometry - not against the plan's
polygons, which is what tools/furncheck.py does for the plants, chairs and
tables. The two are written apart on purpose.

Per piece (owner u<n> / o<n>):

  wall      vertices more than 2 cm inside a wall, a column or a door /
            window frame of the storey (behind the nearest wall face, and
            inside by ray parity; the depth reported is the deepest vertex).
            The wet-wall tiling of the bath kit is set 3 cm into the wall on
            purpose (it hides the 5 cm size snap): 2..4 cm there is `skirt`.
            1..2 cm is counted apart as `skirt` (a back pushed through the
            skirting - invisible, not a defect), and so is anything under
            0.12 m (the skirting's boxes); vertices on the floor itself are
            not judged (they lie level with the walls' bottom faces and
            came out 70-150 mm "deep" by a wall that was not there).
  float     a piece that stands on the floor, with its lowest point more
            than 6 mm over the floor under it (rays down onto the storey's
            floors); `sunk` more than 15 mm under it.
  swing     its plan footprint (the hull of the vertices between 2 cm and
            2.0 m over the floor) in the quarter circle a door leaf sweeps
            (plan_meta doors); `throat`: in a doorway (the opening's width,
            0.5 m into the room on either side).
  outside   footprint vertices more than 4 cm outside every room of its own
            flat (rooms.json polygon_net, loggias included).
  piece     two pieces of one flat whose triangles cross (BVH overlap),
            minus the pairs that are meant to touch (a rug under a bed, a
            vase on a table, a chair tucked under its table, the sink in
            its run...).
  access    a bed with neither long side reachable (0.45 m of floor beside
            it), a wardrobe / hall wardrobe / dresser / washing machine /
            kitchen run with less than 0.55 m of floor in front.
  hung      a wall piece (wall_art, wall_cabinet, curtains, tv screen, ac
            unit, towel rail, mirror) whose back is more than 3 cm off any wall.

Per flat: `kit` - a flat without a kitchen run, a sink or a hob; a bathroom
without a wc or a basin or a shower/bath; `crowd` - a room whose solid
pieces cover more than 55 % of its free floor; `empty` - a living room or
bedroom with no solid piece.

Exit 0 always; the table is the result. --list N prints N examples per class.
"""
import bpy, bmesh, sys, os, json, math, re, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import convex_hull_2d

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(k, d=None):
    return args[args.index(k) + 1] if k in args else d


FURN = arg('--furn', os.path.join(REPO, 'web', 'interior', 'furn'))
INTER = arg('--interior', os.path.join(REPO, 'web', 'interior'))
META = arg('--meta', os.path.join(REPO, 'web', 'plan_meta'))
LEVELS = arg('--levels', 'L01,L02,L03,L04,L05,L06,L07,L08,L09,L10').split(',')
NLIST = int(arg('--list', '6'))
OUTJ = arg('--json')

# floor-standing kinds (their lowest point should be ON the floor)
FLOOR = {'bed_double', 'sofa', 'loveseat', 'armchair', 'pouf', 'table_coffee', 'table_round', 'table_dining', 'chair',
         'kitchen_run', 'kitchen_island', 'fridge_tower', 'oven_tower', 'wardrobe', 'hall_wardrobe', 'dresser',
         'vanity', 'sideboard', 'tall_walnut', 'bookshelf', 'washing_machine', 'laundry_basket', 'bath', 'bath_corner',
         'shower', 'shower_corner', 'floor_lamp', 'desk', 'office_chair', 'wc', 'tv'} | \
        {'plant_' + k for k in ('monstera', 'strelitzia', 'fiddle', 'rubber', 'snake', 'palm', 'olive', 'loggia_pair')} | \
        {'planter_balcony', 'bath_plant'}
WALLHUNG = {'wall_art', 'wall_cabinet', 'curtains', 'ac_unit', 'towel_rail'}
HUNG_CHECK = {'wall_art', 'wall_cabinet', 'towel_rail', 'tv'}   # curtains hang off a ceiling track, the A/C stands
SOFT = {'rug', 'rug_bedroom', 'bath_mat'}
ON = {'decor_vase', 'decor_books', 'decor_bowl', 'decor_candles', 'decor_table_plant', 'plant_herbs', 'plant_succulents',
      'sink', 'hob', 'desk_equipment'}
# pairs allowed to cross (order-free)
ALLOW = [('rug', '*'), ('rug_bedroom', '*'), ('bath_mat', '*'), ('sink', 'kitchen_run'), ('hob', 'kitchen_run'),
         ('sink', 'kitchen_island'), ('hob', 'kitchen_island'), ('decor_*', '*'), ('plant_herbs', '*'),
         ('desk_equipment', 'desk'), ('chair', 'table_dining'), ('chair', 'table_round'), ('chair', 'kitchen_island'),
         ('office_chair', 'desk'), ('pendant', '*'), ('wall_art', '*'), ('curtains', '*'), ('plant_pothos', '*'),
         # meant to meet: the bedside ledge is fixed through the bed's padded
         # wall panel, two legs of one run share the corner, benching desks abut
         ('nightstand', 'bed_double'), ('kitchen_run', 'kitchen_run'), ('desk', 'desk'),
         ('partition_line', 'shower')]
ACCESS_FRONT = {'wardrobe': 0.55, 'hall_wardrobe': 0.55, 'dresser': 0.55, 'washing_machine': 0.55, 'kitchen_run': 0.6,
                'fridge_tower': 0.6, 'oven_tower': 0.6, 'sideboard': 0.45, 'basin': 0.5, 'wc': 0.45}
CLASSES = ('wall', 'skirt', 'float', 'sunk', 'swing', 'throat', 'outside', 'piece', 'access', 'hung', 'kit', 'crowd', 'empty')


def kind_of(name):
    m = re.match(r'in_L\d\d_([uo][\w-]+?)_furn_([a-z_]+?)(\d+)__', name)
    return (m.group(1), m.group(2)) if m else (None, None)


def allowed(a, b):
    for x, y in ALLOW:
        for p, q in ((a, b), (b, a)):
            if (x == p or (x.endswith('*') and p.startswith(x[:-1]))) and (y == '*' or y == q or
                                                                             (y.endswith('*') and q.startswith(y[:-1]))):
                return True
    return False


def pip(x, y, ring):
    c = False
    n = len(ring)
    for i in range(n):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % n]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


def segd(px, py, a, b):
    vx, vy = b[0] - a[0], b[1] - a[1]
    L2 = vx * vx + vy * vy or 1e-12
    t = max(0.0, min(1.0, ((px - a[0]) * vx + (py - a[1]) * vy) / L2))
    return math.hypot(px - a[0] - vx * t, py - a[1] - vy * t)


def ring_d(x, y, ring):
    return min(segd(x, y, ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring)))


def in_rings(x, y, rings):
    return sum(1 for r in rings if pip(x, y, r)) % 2 == 1


def net_rings(room):
    out = []
    for key in ('polygon_net', 'polygon'):
        pj = room.get(key)
        if not pj:
            continue
        for q in (pj if isinstance(pj, list) else [pj]):
            out.append([q['outline']] + list(q.get('holes') or []))
        break
    return out


def hull_poly(pts):
    if len(pts) < 3:
        return pts
    idx = convex_hull_2d(pts)
    return [tuple(pts[i]) for i in idx]


def poly_area(P):
    return 0.5 * abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))))


def sector(D):
    hx, hy = D['hinge']
    a0, a1 = D['shut'], D['shut'] + D['open']
    return [(hx, hy)] + [(hx + D['w'] * math.cos(math.radians(a0 + (a1 - a0) * k / 10.0)),
                          hy + D['w'] * math.sin(math.radians(a0 + (a1 - a0) * k / 10.0))) for k in range(11)]


def poly_overlap(A, B, step=0.04):
    """Area (m2, sampled) of convex A inside polygon B."""
    xs = [p[0] for p in A]; ys = [p[1] for p in A]
    xs2 = [p[0] for p in B]; ys2 = [p[1] for p in B]
    x0, x1 = max(min(xs), min(xs2)), min(max(xs), max(xs2))
    y0, y1 = max(min(ys), min(ys2)), min(max(ys), max(ys2))
    if x1 <= x0 or y1 <= y0:
        return 0.0
    n = 0
    y = y0 + step / 2
    while y < y1:
        x = x0 + step / 2
        while x < x1:
            if pip(x, y, A) and pip(x, y, B):
                n += 1
            x += step
        y += step
    return n * step * step


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']


def world_tris(objs):
    V, T = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        M = o.matrix_world
        base = len(V)
        V.extend([M @ v.co for v in me.vertices])
        me.calc_loop_triangles()
        T.extend([tuple(base + i for i in t.vertices) for t in me.loop_triangles])
        o.evaluated_get(dg).to_mesh_clear()
    return V, T


def plan(v):
    return (v.x, -v.y)


R = json.load(open(os.path.join(REPO, 'blender', 'plans', 'rooms.json')))
IDX = json.load(open(os.path.join(FURN, 'index.json')))
RESULT = {}
EX = {c: [] for c in CLASSES}
t0 = time.time()
for lv in LEVELS:
    t1 = time.time()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    inter = load(os.path.join(INTER, lv + '.glb'))
    furn = load(os.path.join(FURN, lv + '.glb'))
    LZ = IDX['levels'][lv]['z']
    walls = [o for o in inter if '_walls__' in o.name or '_frames__' in o.name]
    floors = [o for o in inter if re.search(r'_(floor|loggia|threshold)__', o.name)]
    V, T = world_tris(walls)
    WB = BVHTree.FromPolygons(V, T, epsilon=0.0)
    V, T = world_tris(floors)
    FB = BVHTree.FromPolygons(V, T, epsilon=0.0)

    def inside_walls(v):
        # parity along two horizontal rays (the wall solids are closed sideways)
        odd = 0
        for dv in (Vector((1, 0.0007, 0)), Vector((0.0011, 1, 0))):
            o, n = v.copy(), 0
            for _k in range(40):
                h = WB.ray_cast(o, dv, 60.0)
                if h[0] is None:
                    break
                n += 1
                o = h[0] + dv * 1e-4
            odd += n % 2
        return odd == 2
    meta = json.load(open(os.path.join(META, lv + '.json')))
    leaves = list(meta.get('doors') or [])
    for coll in ('flats', 'offices'):
        for u in meta.get(coll) or []:
            leaves += [dict(d, owner=u.get('token')) for d in (u.get('doors') or [])]
    swings = [(d.get('node') or d.get('id'), sector(d)) for d in leaves]
    units = IDX['levels'][lv]['units']
    info = {}
    for nd in units.values():
        for p in nd['pieces']:
            info[p['node']] = p
    pcs = {}
    for o in furn:
        owner, kind = kind_of(o.name)
        if kind is None:
            continue
        Vw, Tw = world_tris([o])
        if not Vw:
            continue
        p = info.get(o.name, {})
        fz = LZ
        # the floor under the piece: rays down at its footprint's centre and corners
        cx = sum(v.x for v in Vw) / len(Vw); cy = sum(v.y for v in Vw) / len(Vw)
        hit = FB.ray_cast(Vector((cx, cy, LZ + 1.2)), Vector((0, 0, -1)), 3.0)
        if hit[0] is not None:
            fz = hit[0].z
        zmin = min(v.z for v in Vw); zmax = max(v.z for v in Vw)
        foot = [plan(v) for v in Vw if fz + 0.02 < v.z < fz + 2.0]
        hull = hull_poly(foot) if len(foot) >= 3 else []
        pcs[o.name] = dict(name=o.name, owner=owner, kind=kind, V=Vw, T=Tw, fz=fz, zmin=zmin, zmax=zmax, hull=hull,
                           room=p.get('room'), rot=p.get('rot'), at=p.get('at'), z=p.get('z') or 0.0,
                           bvh=BVHTree.FromPolygons(Vw, Tw, epsilon=0.0))
    flags = {c: [] for c in CLASSES}

    def flag(c, p, why):
        flags[c].append((p['name'] if isinstance(p, dict) else p, why))

    rooms_of = {}
    for num, u in units.items():
        rec = (R['offices'] if u['office'] else R['flats']).get(num)
        if rec:
            rooms_of[u['token']] = rec
    for p in pcs.values():
        k = p['kind']
        # ---- walls
        deep, nd = 0.0, 0
        sk = 0
        step = max(1, len(p['V']) // 600)
        for v in p['V'][::step]:
            if v.z < p['fz'] + 0.015:
                # on the floor: level with the walls' own bottom faces, where
                # the nearest face and the ray parity both lie (every pot,
                # plinth and bed foot by a wall came out 70-150 mm "deep")
                continue
            loc, nrm, _i, dist = WB.find_nearest(v, 0.4)
            if loc is not None and v.z < p['fz'] + 0.12 and dist > 0.02 and (v - loc).dot(nrm) < 0:
                # skirting height: the skirting's own boxes stand in the
                # walls mesh, and a piece's foot behind them is out of sight
                # (washing machines, plinths, bed bases) - counted as `skirt`
                sk += 1
                continue
            if loc is None or dist < 0.003 or dist > 0.15:
                continue
            # behind the nearest wall face AND inside by parity: a wall is at
            # most 0.3 m thick, so a vertex deeper than 0.15 is in a room
            if (v - loc).dot(nrm) < 0 and inside_walls(v):
                if dist > 0.02:
                    nd += 1
                    deep = max(deep, dist)
                elif dist > 0.01:
                    sk += 1
        if k == 'curtains':
            nd = sk = 0                  # the cloth hangs into the window's reveal
        if nd and k in ('shower_corner', 'shower', 'bath', 'bath_corner') and deep < 0.04:
            sk, nd = sk + nd, 0
        if nd:
            flag('wall', p, '%d verts, %.0f mm deep' % (nd, deep * 1000))
        elif sk:
            flag('skirt', p, '%d verts 10-20 mm in' % sk)
        # ---- floor
        if k in FLOOR and not p['z']:
            gap = p['zmin'] - p['fz']
            if gap > 0.006:
                flag('float', p, '%.0f mm over the floor' % (gap * 1000))
            elif gap < -0.015:
                flag('sunk', p, '%.0f mm under the floor' % (-gap * 1000))
        # ---- door swings, throats
        if p['hull'] and k not in SOFT and k not in ON and k not in ('pendant',):
            if p['zmin'] < p['fz'] + 2.0:
                for nm, S in swings:
                    a = poly_overlap(p['hull'], S)
                    if a > 0.01:
                        flag('swing', p, '%.2f m2 in the swing of %s' % (a, nm))
        # ---- outside its own flat
        rec = rooms_of.get(p['owner'])
        if rec and p['hull'] and k not in ('curtains',):
            rings = [rg for r in rec['rooms'] for rg in net_rings(r)]
            bad = 0
            far = 0.0
            for (x, y) in p['hull']:
                if any(in_rings(x, y, rg) for rg in rings):
                    continue
                d = min(ring_d(x, y, rg[0]) for rg in rings)
                if d > 0.04:
                    bad += 1
                    far = max(far, d)
            if bad:
                flag('outside', p, '%d hull points out of the flat, up to %.2f m' % (bad, far))
        # ---- wall pieces: back on a wall
        if k in HUNG_CHECK:
            r = math.radians(p['rot'] or 0.0)
            back = Vector((-math.cos(r), math.sin(r), 0.0))       # plan -> blender (x, -y)
            zs = [v for v in p['V'] if v.z > p['fz'] + 1.0] if k == 'tv' else p['V']
            if zs:
                c = sum(zs, Vector()) / len(zs)
                hit = WB.ray_cast(c, back, 1.5)
                ext = max((v - c).dot(back) for v in zs)
                if hit[0] is None or hit[3] - ext > 0.03:
                    flag('hung', p, 'back %s off the wall' % ('far' if hit[0] is None else '%.0f mm' % ((hit[3] - ext) * 1000)))
    # ---- pieces crossing pieces (same flat)
    by_owner = {}
    for p in pcs.values():
        by_owner.setdefault(p['owner'], []).append(p)
    for owner, L in by_owner.items():
        for i in range(len(L)):
            for j in range(i + 1, len(L)):
                a, b = L[i], L[j]
                if allowed(a['kind'], b['kind']):
                    continue
                if a['zmax'] < b['zmin'] or b['zmax'] < a['zmin']:
                    continue
                if not a['hull'] or not b['hull']:
                    continue
                ax = [q[0] for q in a['hull']]; bx = [q[0] for q in b['hull']]
                ay = [q[1] for q in a['hull']]; by = [q[1] for q in b['hull']]
                if max(ax) < min(bx) or max(bx) < min(ax) or max(ay) < min(by) or max(by) < min(ay):
                    continue
                ov = a['bvh'].overlap(b['bvh'])
                if len(ov) > 2:
                    flag('piece', a, '%d tri pairs cross %s' % (len(ov), b['name']))
    # ---- access and per-flat checks
    for owner, L in by_owner.items():
        rec = rooms_of.get(owner)
        if not rec:
            continue
        solids = [q for q in L if q['kind'] not in SOFT and q['kind'] not in ON and q['kind'] not in WALLHUNG
                  and q['kind'] != 'pendant' and q['hull'] and q['zmin'] < q['fz'] + 1.0 and q['zmax'] > q['fz'] + 0.3]
        rings = [rg for r in rec['rooms'] for rg in net_rings(r)]

        def free(x, y, me):
            if not any(in_rings(x, y, rg) for rg in rings):
                return False
            if any(ring_d(x, y, rg[0]) < 0.12 for rg in rings if in_rings(x, y, rg)):
                return False
            for q in solids:
                if q is me:
                    continue
                if pip(x, y, q['hull']):
                    return False
            return True
        for p in L:
            k = p['kind']
            if p['rot'] is None or not p['hull']:
                continue
            r = math.radians(p['rot'])
            f = (math.cos(r), math.sin(r)); g = (-f[1], f[0])
            # local extents along f and g
            fs = [(x - p['at'][0]) * f[0] + (y - p['at'][1]) * f[1] for x, y in p['hull']]
            gs = [(x - p['at'][0]) * g[0] + (y - p['at'][1]) * g[1] for x, y in p['hull']]
            if k == 'bed_double':
                ok_sides = 0
                for s in (1, -1):
                    gg = (max(gs) if s > 0 else min(gs)) + s * 0.30
                    pts = [(p['at'][0] + f[0] * t + g[0] * gg, p['at'][1] + f[1] * t + g[1] * gg)
                           for t in (min(fs) * 0.2, 0.0, max(fs) * 0.6)]
                    if sum(free(x, y, p) for x, y in pts) >= 2:
                        ok_sides += 1
                if not ok_sides:
                    flag('access', p, 'neither long side of the bed is reachable')
            elif k in ACCESS_FRONT:
                ff = max(fs) + ACCESS_FRONT[k] * 0.6
                ws = (max(gs) - min(gs))
                pts = [(p['at'][0] + f[0] * ff + g[0] * t, p['at'][1] + f[1] * ff + g[1] * t)
                       for t in (min(gs) + ws * 0.25, (min(gs) + max(gs)) / 2, min(gs) + ws * 0.75)]
                if sum(free(x, y, p) for x, y in pts) < 2:
                    flag('access', p, 'less than %.2f m free in front' % ACCESS_FRONT[k])
        kinds = {q['kind'] for q in L}
        if owner.startswith('u'):
            miss = [k for k in ('kitchen_run', 'sink', 'hob', 'wc', 'basin') if k not in kinds
                    and not (k in ('kitchen_run', 'hob', 'sink') and 'kitchen_island' in kinds)]
            if not ({'shower', 'shower_corner', 'bath', 'bath_corner'} & kinds):
                miss.append('shower/bath')
            if miss:
                flag('kit', owner, 'no ' + ', '.join(miss))
        for r in rec['rooms']:
            rg = net_rings(r)
            if not rg:
                continue
            A = sum(poly_area(x[0]) - sum(poly_area(h) for h in x[1:]) for x in rg)
            inroom = [q for q in solids if q['room'] == r['id']]
            cov = sum(poly_area(q['hull']) for q in inroom)
            if A > 2.0 and cov / A > 0.55:
                flag('crowd', owner, '%s %s: %.0f %% of %.1f m2 covered' % (r['id'], r['kind'], cov / A * 100, A))
            if r['kind'] in ('living_kitchen', 'living', 'studio', 'bedroom') and not inroom:
                flag('empty', owner, '%s %s (%.1f m2) has no furniture' % (r['id'], r['kind'], A))
    RESULT[lv] = {c: len(v) for c, v in flags.items()}
    RESULT[lv]['n'] = len(pcs)
    for c, v in flags.items():
        EX[c].extend([(lv,) + t for t in v])
    print('[furnplace] %s %4d pieces  %s  %.0f s' % (lv, len(pcs), ' '.join('%s=%d' % (c, len(v)) for c, v in flags.items() if v),
                                               time.time() - t1), flush=True)

print('\nlevel ' + ''.join('%8s' % c for c in CLASSES) + '       n')
for lv, r in RESULT.items():
    print('%-5s ' % lv + ''.join('%8d' % r[c] for c in CLASSES) + '%8d' % r['n'])
print('all   ' + ''.join('%8d' % sum(r[c] for r in RESULT.values()) for c in CLASSES))
for c in CLASSES:
    if EX[c]:
        kinds = {}
        for e in EX[c]:
            kk = kind_of(e[1])[1] if e[1].startswith('in_') else 'flat'
            kinds[kk] = kinds.get(kk, 0) + 1
        print('\n%s by kind: %s' % (c, ', '.join('%s %d' % kv for kv in sorted(kinds.items(), key=lambda t: -t[1]))))
        for e in EX[c][:NLIST]:
            print('   %s %s: %s' % e)
if OUTJ:
    json.dump(dict(result=RESULT, examples={c: v for c, v in EX.items()}), open(OUTJ, 'w'), indent=0)
print('[furnplace] done in %.0f s' % (time.time() - t0))
