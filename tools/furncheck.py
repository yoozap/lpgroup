#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Where do the plants, chairs and tables stand, and is it a good place?

    python3 tools/furncheck.py [--furn DIR] [--meta DIR] [--levels L03,L04] [--json OUT] [--list N]
    python3 tools/furncheck.py --diff DIR_A DIR_B        which nodes moved between two builds

Reads the furniture AS BUILT: every node's transform and its mesh's bounds
out of <furn>/<LEVEL>.glb (the POSITION accessors' min/max; no Draco decode),
the kind / room / solid box of each from <furn>/index.json, the rooms, doors
and windows from blender/plans/rooms.json and the door leaves from
<meta>/<LEVEL>.json. It imports nothing from blender/lib_dress.py: the rules
there and the checks here are written twice on purpose.

For every floor plant, chair and table (table_round, table_dining,
table_coffee, desk; and the pouf, for a and b) it reports, per level:

 a  in the way
    a_door      the footprint stands in a doorway's throat (the opening's
                width, 0.9 m into the room)
    a_lane      within a body's radius (0.24 m) of the natural walking line
                between two of the room's openings (the cheapest path that
                keeps to the middle of the free floor, found WITHOUT the piece)
    a_block     with the piece in, two openings that had a 0.6 m passage
                between them no longer have one (the walker's body is 0.48)
    a_squeeze   the same for a 0.8 m passage: tight, not shut
    a_free      a floor plant standing free: the pot's edge more than 0.25 m
                from every wall and its leaves more than 0.10 m from every
                wall (a_free_pot: the pot's edge alone, whatever the leaves do)
 b  through something
    b_wall      the solid footprint (the pot, for a plant) leaves the room's
                free floor, or the mesh's box does by more than 5 cm
    b_swing     in the quarter circle a door leaf sweeps
    b_windoor   in front of a balcony door (its width, 0.8 m deep)
    b_piece     overlaps another piece (footprints by more than 0.01 m2 where
                their heights overlap); a chair and its own table are c's
    b_leaves    a plant's crown through a wall (> 6 cm) or into a tall piece
 c  chairs and tables
    c_facing    a chair more than 35 deg off the line to its table / screen
    c_through   a chair pushed through its table (its middle under the top,
                or the top more than 0.25 m over the seat)
    c_orphan    a chair with no table (desk) within 0.9 m of it
    c_far       a chair more than 0.30 m clear of its table's edge
    c_set       a table without its chairs (long table: not 4; round: under
                2; desk: none), a coffee table with no sofa within 2.6 m
 d  out of place
    d_room      the node's origin is not on its own room's floor
    d_z         floating or sunk (> 3 cm), or not at the height the index says
    d_decor     (vases) nothing under a piece that stands on a table

Counts are pieces, a piece may be in several classes; `any` is pieces with
at least one flag.
"""
import json
import math
import os
import struct
import sys

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
import shapely
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOMS = os.path.join(REPO, 'blender', 'plans', 'rooms.json')

CELL = 0.05
R_BODY = 0.24           # walk.js WALK.R
PLANTS = ('plant_monstera', 'plant_strelitzia', 'plant_fiddle', 'plant_rubber', 'plant_snake', 'plant_palm',
          'plant_olive', 'bath_plant', 'plant_loggia_pair', 'planter_balcony')
CHAIRS = ('chair', 'office_chair')
SEATS = ('pouf',)       # checked for being in the way (a) and through something (b), like a chair without a table
TABLES = ('table_round', 'table_dining', 'table_coffee', 'desk')
ROUND = ('table_round', 'table_coffee', 'pouf') + PLANTS
CLASSES = ('a_door', 'a_lane', 'a_block', 'a_squeeze', 'a_free', 'a_free_pot', 'b_wall', 'b_swing', 'b_windoor', 'b_piece',
           'b_leaves', 'c_facing', 'c_through', 'c_orphan', 'c_far', 'c_set', 'd_room', 'd_z', 'd_decor')


def fwd(h):
    return (math.cos(math.radians(h)), math.sin(math.radians(h)))


# ------------------------------------------------------------ the files
def glb_nodes(path):
    """node name -> dict(at [x, y] plan, z, rot plan deg, bb local (x0, y0, z0, x1, y1, z1) in the
    piece's own frame: +X the way it faces, +Y to its left as Blender has it)."""
    with open(path, 'rb') as f:
        f.read(12)
        n, _t = struct.unpack('<II', f.read(8))
        G = json.loads(f.read(n))
    acc = G['accessors']
    mb = {}
    for i, m in enumerate(G['meshes']):
        lo, hi = [9e9] * 3, [-9e9] * 3
        for pr in m['primitives']:
            a = acc[pr['attributes']['POSITION']]
            lo = [min(u, v) for u, v in zip(lo, a['min'])]
            hi = [max(u, v) for u, v in zip(hi, a['max'])]
        mb[i] = (lo, hi)
    out = {}
    for nd in G['nodes']:
        if 'mesh' not in nd:
            continue
        T = nd.get('translation', [0, 0, 0])
        q = nd.get('rotation', [0, 0, 0, 1])
        # glTF (X, Y, Z) = Blender (x, z, -y) = plan (x, z, y); a turn of th about +Y is plan heading -th
        th = 2.0 * math.atan2(q[1], q[3])
        lo, hi = mb[nd['mesh']]
        out[nd['name']] = dict(at=(T[0], T[2]), z=T[1], rot=(-math.degrees(th)) % 360.0,
                               tilt=math.hypot(q[0], q[2]),
                               bb=(lo[0], -hi[2], lo[1], hi[0], -lo[2], hi[1]))
    return out


def rect(c, w, d, h):
    f = fwd(h)
    p = (-f[1], f[0])
    return Polygon([(c[0] + p[0] * w / 2 * sx + f[0] * d / 2 * sy, c[1] + p[1] * w / 2 * sx + f[1] * d / 2 * sy)
                    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))])


def local_rect(at, rot, x0, y0, x1, y1):
    f = fwd(rot)
    g = fwd(rot - 90.0)
    return Polygon([(at[0] + f[0] * x + g[0] * y, at[1] + f[1] * x + g[1] * y)
                    for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])


def room_poly(r):
    pj = r.get('polygon_net') or (r.get('polygon') if r['kind'] in ('balcony', 'loggia') else None)
    if not pj:
        return None
    if isinstance(pj, list):
        pj = max(pj, key=lambda q: len(q['outline']))
    P = Polygon(pj['outline'], pj.get('holes') or [])
    return P if P.is_valid else P.buffer(0)


class Piece:
    pass


class Room:
    """One room's floor on a 5 cm grid, its openings, and the walking tests."""

    def __init__(self, r, poly):
        self.r, self.poly, self.id, self.kind = r, poly, r['id'], r['kind']
        x0, y0, x1, y1 = poly.bounds
        self.x0, self.y0 = x0 - 0.1, y0 - 0.1
        self.nx = int(math.ceil((x1 + 0.1 - self.x0) / CELL))
        self.ny = int(math.ceil((y1 + 0.1 - self.y0) / CELL))
        gx = self.x0 + (np.arange(self.nx) + 0.5) * CELL
        gy = self.y0 + (np.arange(self.ny) + 0.5) * CELL
        self.GX, self.GY = np.meshgrid(gx, gy)
        self.floor = shapely.contains_xy(poly, self.GX, self.GY)
        self.ring = poly.boundary
        # openings: (centre, width, inward normal, the point 0.4 m inside)
        self.doors = []
        for dr in r.get('doors') or []:
            c = dr['centre']
            n = self.inward(c)
            if n is None:
                continue
            self.doors.append(dict(c=c, w=dr.get('width') or 0.8, n=n, to=dr.get('to'),
                                   p=(c[0] + n[0] * 0.4, c[1] + n[1] * 0.4)))
        self.masks = {}

    def inward(self, c):
        """The inward normal of the wall an opening at c is in."""
        best = None
        rings = [self.poly.exterior] + list(self.poly.interiors)
        for ring in rings:
            co = list(ring.coords)
            for a, b in zip(co[:-1], co[1:]):
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L < 0.08:
                    continue
                u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
                t = (c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1]
                if t < -0.15 or t > L + 0.15:
                    continue
                q = (a[0] + u[0] * t, a[1] + u[1] * t)
                dd = math.hypot(c[0] - q[0], c[1] - q[1])
                if dd < 0.6 and (best is None or dd < best[0]):
                    n = (-u[1], u[0])
                    m = ((a[0] + b[0]) / 2 + n[0] * 0.03, (a[1] + b[1]) / 2 + n[1] * 0.03)
                    if not self.poly.contains(Point(m)):
                        n = (-n[0], -n[1])
                    best = (dd, n)
        return best[1] if best else None

    def mask(self, key, poly):
        if key not in self.masks:
            x0, y0, x1, y1 = poly.bounds
            if x1 < self.x0 or y1 < self.y0 or x0 > self.x0 + self.nx * CELL or y0 > self.y0 + self.ny * CELL:
                self.masks[key] = None
            else:
                self.masks[key] = shapely.contains_xy(poly, self.GX, self.GY)
        return self.masks[key]

    def clearance(self, obstacles):
        free = self.floor.copy()
        for key, poly in obstacles:
            m = self.mask(key, poly)
            if m is not None:
                free &= ~m
        return ndimage.distance_transform_edt(free) * CELL

    def seed(self, ok, d, reach=0.8):
        """The cell of `ok` nearest the opening's inside point."""
        dd = np.hypot(self.GX - d['p'][0], self.GY - d['p'][1])
        dd[~ok] = 9e9
        j, i = np.unravel_index(np.argmin(dd), dd.shape)
        return (j, i) if dd[j, i] < reach else None

    def lanes(self, clr):
        """The natural lines between every two openings: cheapest paths for a
        body's centre, a step costing more the nearer a wall it is (nothing
        extra from 1 m of clearance up)."""
        ok = clr >= R_BODY
        seeds = [self.seed(ok, d) for d in self.doors]
        live = [k for k, s in enumerate(seeds) if s is not None]
        if len(live) < 2:
            return []
        idx = -np.ones(ok.shape, int)
        idx[ok] = np.arange(ok.sum())
        pen = 1.0 + 3.0 * np.clip(1.0 - clr, 0.0, 1.0) ** 2
        rows, cols, vals = [], [], []
        H, W = ok.shape
        for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
            a = (slice(0, H - dj), slice(max(0, -di), W - max(0, di)))
            b = (slice(dj, H), slice(max(0, di), W - max(0, -di)))
            both = ok[a] & ok[b]
            if di and dj:
                # no cutting a corner between two blocked cells
                both &= ok[(slice(0, H - dj), slice(max(0, di), W - max(0, -di)))] & \
                    ok[(slice(dj, H), slice(max(0, -di), W - max(0, di)))]
            w = CELL * math.hypot(dj, di) * 0.5 * (pen[a] + pen[b])
            rows.append(idx[a][both]); cols.append(idx[b][both]); vals.append(w[both])
        n = int(ok.sum())
        Gm = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
        src = [idx[seeds[k]] for k in live]
        dist, pred = dijkstra(Gm, directed=False, indices=src, return_predecessors=True)
        jj, ii = np.nonzero(ok)
        out = []
        for a in range(len(live)):
            for b in range(a + 1, len(live)):
                t = src[b]
                if not np.isfinite(dist[a, t]):
                    continue
                path = [t]
                while path[-1] != src[a]:
                    path.append(pred[a, path[-1]])
                pts = [(self.x0 + (ii[k] + 0.5) * CELL, self.y0 + (jj[k] + 0.5) * CELL) for k in path]
                if len(pts) > 1:
                    out.append((live[a], live[b], LineString(pts)))
        return out

    def joined(self, clr, R=0.40):
        """Which openings have a passage 2R wide between them."""
        ok = clr >= R
        lab, _n = ndimage.label(ok, structure=np.ones((3, 3)))
        ids = []
        for d in self.doors:
            s = self.seed(ok, d, reach=1.0)
            ids.append(lab[s] if s is not None else 0)
        return ids


# ------------------------------------------------------------ the audit
def load_level(lv, furn, meta, R, index):
    nodes = glb_nodes(os.path.join(furn, lv + '.glb'))
    M = json.load(open(os.path.join(meta, lv + '.json')))
    leaves = list(M.get('doors') or [])
    for coll in ('flats', 'offices'):
        for u in M.get(coll) or []:
            leaves += u.get('doors') or []
    swings = []
    for D in leaves:
        hx, hy = D['hinge']
        a0, a1 = D['shut'], D['shut'] + D['open']
        pts = [(hx, hy)] + [(hx + D['w'] * math.cos(math.radians(a0 + (a1 - a0) * k / 8.0)),
                             hy + D['w'] * math.sin(math.radians(a0 + (a1 - a0) * k / 8.0))) for k in range(9)]
        P = Polygon(pts)
        swings.append((D.get('node') or D.get('id'), P if P.is_valid else P.buffer(0)))
    return nodes, swings, index['levels'][lv]


def footprint(p):
    """The solid footprint (the index's box; the pot, for a plant), else the mesh's box."""
    b = p.box
    if p.kind in ROUND and p.kind not in PLANTS:
        # a disc as the mesh has it (the coffee table's index box is the drawn rectangle)
        f, g = fwd(p.rot), fwd(p.rot - 90.0)
        mx, my = (p.bb[0] + p.bb[3]) / 2, (p.bb[1] + p.bb[4]) / 2
        return Point(p.at[0] + f[0] * mx + g[0] * my, p.at[1] + f[1] * mx + g[1] * my).buffer(
            min(p.bb[3] - p.bb[0], p.bb[4] - p.bb[1]) / 2, 16)
    if b:
        if p.kind in ROUND:
            return Point(b['centre']).buffer(min(b['size']) / 2, 16)
        if b.get('axis_aligned'):
            cx, cy = b['centre']
            hx, hy = b['size'][0] / 2, b['size'][1] / 2
            return Polygon([(cx - hx, cy - hy), (cx + hx, cy - hy), (cx + hx, cy + hy), (cx - hx, cy + hy)])
        return rect(b['centre'], b['size'][0], b['size'][1], b.get('heading', 0.0))
    return p.mesh


def audit_level(lv, furn, meta, R, index, levelz):
    nodes, swings, L = load_level(lv, furn, meta, R, index)
    flags = []          # (class, piece, detail)
    stats = dict(plants=0, chairs=0, tables=0, missing=0)

    def flag(cls, p, detail=''):
        flags.append((cls, p, detail))

    for num, u in L['units'].items():
        rec = (R['offices'] if u.get('office') else R['flats'])[num]
        rooms = {}
        for r in rec['rooms']:
            P = room_poly(r)
            if P is not None:
                rooms[r['id']] = Room(r, P)
        desks = [f for f in rec['furniture'] if f['kind'] == 'desk']
        sofas = [f for f in rec['furniture'] if f['kind'] == 'sofa']
        pcs = []
        for q in u['pieces']:
            nd = nodes.get(q['node'])
            if nd is None:
                stats['missing'] += 1
                continue
            p = Piece()
            p.node, p.kind, p.room, p.box, p.drawn = q['node'], q['kind'], q.get('room'), q.get('box'), q['drawn']
            p.iz = q.get('z') or 0.0
            p.at, p.rot, p.bb, p.z = nd['at'], nd['rot'], nd['bb'], nd['z'] - levelz
            p.irot, p.iat, p.tilt = q['rot'], q['at'], nd['tilt']
            p.mesh = local_rect(p.at, p.rot, p.bb[0], p.bb[1], p.bb[3], p.bb[4])
            p.z0, p.z1 = p.z + p.bb[2], p.z + p.bb[5]
            p.fp = footprint(p)
            if p.kind == 'desk':
                for f in desks:
                    if math.hypot(f['centre'][0] - p.at[0], f['centre'][1] - p.at[1]) < 0.02:
                        ol = f['outline']['outline'] if isinstance(f.get('outline'), dict) else f['outline']
                        D = Polygon(ol)
                        p.fp = D if D.is_valid else D.buffer(0)
            p.alts = None
            if p.kind == 'sofa' and p.box:
                # an L: the index box is the whole L's; the chaise is at one end (the file does not say
                # which), so a piece in the L's lap is tested against both and the better one counts
                for f in sofas:
                    if math.hypot(f['centre'][0] - p.at[0], f['centre'][1] - p.at[1]) < 0.02:
                        sw, clen = p.box['size']
                        sd = round(round(max(0.80, min(1.05, f['size'][1])) / 0.05) * 0.05, 3)
                        if clen > sd + 0.2:
                            span = sw - 0.20
                            mw = span / (1 if span < 0.95 else (2 if span < 1.85 else 3))
                            fx, gx = fwd(p.rot), fwd(p.rot - 90.0)
                            base = rect(p.at, sw, sd, p.rot)
                            p.alts = []
                            for s in (1, -1):
                                lx, ly = sd / 2 + (clen - sd) / 2, s * (sw / 2 - mw / 2)
                                cc = (p.at[0] + fx[0] * lx + gx[0] * ly, p.at[1] + fx[1] * lx + gx[1] * ly)
                                p.alts.append(base.union(rect(cc, mw, clen - sd, p.rot)))
            p.unit, p.level = num, lv
            pcs.append(p)

        def solid(p):
            return bool(p.box) and p.z1 > 0.4 and p.z0 < 1.4

        for p in pcs:
            plant, chair, table = p.kind in PLANTS, p.kind in CHAIRS, p.kind in TABLES
            if not (plant or chair or table or p.kind in SEATS):
                if p.kind.startswith('decor_') and p.iz > 0.3:
                    under = [q for q in pcs if q is not p and q.fp.contains(Point(p.at)) and abs(q.z1 - p.z) < 0.06]
                    if not under:
                        flag('d_decor', p, 'z %.2f, nothing under it' % p.z)
                continue
            stats['plants' if plant else 'chairs' if chair or p.kind in SEATS else 'tables'] += 1
            room = rooms.get(p.room)
            # ---- d: where the node really is
            if math.hypot(p.at[0] - p.iat[0], p.at[1] - p.iat[1]) > 0.01 or \
                    abs((p.rot - p.irot + 180) % 360 - 180) > 0.5 or p.tilt > 1e-3:
                flag('d_z', p, 'the file and the index disagree: at %s / %s rot %.1f / %.1f tilt %.3f'
                     % (tuple(round(v, 3) for v in p.at), p.iat, p.rot, p.irot, p.tilt))
            if abs(p.z - p.iz) > 0.005:
                flag('d_z', p, 'node at z %.3f, index says %.3f' % (p.z, p.iz))
            elif abs(p.bb[2]) > 0.03:
                flag('d_z', p, 'mesh bottom %.3f off its origin' % p.bb[2])
            elif p.iz > 0.05 and not (room and room.kind in ('balcony', 'loggia')):
                flag('d_z', p, 'a floor piece %.3f over the floor' % p.iz)
            if room is None:
                flag('d_room', p, 'no room %r' % p.room)
                continue
            if not room.poly.contains(Point(p.at)):
                flag('d_room', p, 'origin %.2f m off the floor of %s' % (room.poly.distance(Point(p.at)), room.id))
            # ---- b: walls
            out = p.fp.difference(room.poly)
            if out.area > 0.002 and max(room.poly.distance(Point(c)) for c in out.convex_hull.exterior.coords) > 0.02:
                flag('b_wall', p, 'footprint %.3f m2 off the floor' % out.area)
            elif not plant and p.kind != 'desk':
                far = max(room.poly.distance(Point(c)) for c in p.mesh.exterior.coords)
                if far > 0.05:
                    flag('b_wall', p, 'mesh box %.2f m through the wall' % far)
            if plant:
                crown = Point(0, 0).buffer(1.0, 24)
                crown = shapely.affinity.scale(crown, (p.bb[3] - p.bb[0]) / 2, (p.bb[4] - p.bb[1]) / 2)
                crown = shapely.affinity.rotate(crown, p.rot, origin=(0, 0))
                f, g = fwd(p.rot), fwd(p.rot - 90.0)
                mx, my = (p.bb[0] + p.bb[3]) / 2, (p.bb[1] + p.bb[4]) / 2
                crown = shapely.affinity.translate(crown, p.at[0] + f[0] * mx + g[0] * my, p.at[1] + f[1] * mx + g[1] * my)
                p.crown = crown
                o = crown.difference(room.poly)
                dep = max([room.poly.distance(Point(c)) for c in o.convex_hull.exterior.coords]) if o.area > 1e-4 else 0.0
                if dep > 0.06:
                    flag('b_leaves', p, 'crown %.2f m through a wall' % dep)
                else:
                    zc = p.z0 + 0.35 * (p.z1 - p.z0)
                    for q in pcs:
                        if q is p or not q.box or q.z1 < zc + 0.05 or q.z0 > p.z1 - 0.05:
                            continue
                        a = crown.intersection(q.fp).area
                        if a > 0.03:
                            flag('b_leaves', p, 'crown %.2f m2 into %s' % (a, q.node))
                            break
                # ---- a_free: against a wall, or not
                pot = room.ring.distance(p.fp)
                leaf = room.ring.distance(crown) if o.area <= 1e-4 else 0.0
                p.pot_gap, p.leaf_gap = pot, leaf
                if pot > 0.25:
                    flag('a_free_pot', p, 'pot edge %.2f m from the nearest wall (leaves %.2f)' % (pot, leaf))
                    if leaf > 0.10:
                        flag('a_free', p, 'pot edge %.2f m, leaves %.2f m from the nearest wall, in %s %s'
                             % (pot, leaf, room.kind, room.id))
            # ---- b: swings, balcony doors, other pieces
            for name, S in swings:
                if p.fp.intersection(S).area > 0.004:
                    flag('b_swing', p, 'in the swing of %s' % name)
                    break
            for wd in room.r.get('windows') or []:
                if wd.get('kind') == 'window':
                    continue
                o = fwd(wd.get('outward', 0.0))
                c = wd['centre']
                n = room.inward(c) or (-o[0], -o[1])
                Z = rect((c[0] + n[0] * 0.4, c[1] + n[1] * 0.4), wd.get('width') or 0.9, 0.8,
                         math.degrees(math.atan2(n[1], n[0])))
                if p.fp.intersection(Z).area > 0.004:
                    flag('b_windoor', p, 'in front of the balcony door at %s' % (c,))
                    break
            for q in pcs:
                if q is p or q.kind in ('rug', 'rug_bedroom', 'bath_mat'):
                    continue
                if (chair and q.kind in TABLES + ('desk_equipment',)) or (table and q.kind in CHAIRS):
                    continue
                if p.kind == 'desk' and q.kind == 'desk_equipment':
                    continue
                if min(p.z1, q.z1) - max(p.z0, q.z0) < 0.03:
                    continue
                zq = q.fp
                if plant:
                    # the pot only, at the pot's height
                    if q.z0 > 0.45:
                        continue
                a = p.fp.intersection(zq).area if not q.alts else min(p.fp.intersection(z).area for z in q.alts)
                if a > 0.01:
                    flag('b_piece', p, '%.3f m2 into %s' % (a, q.node))
                    break
            # ---- a: doors, lanes, squeeze
            for d in room.doors:
                n = d['n']
                Z = rect((d['c'][0] + n[0] * 0.45, d['c'][1] + n[1] * 0.45), d['w'], 0.9,
                         math.degrees(math.atan2(n[1], n[0])))
                if p.fp.intersection(Z).area > 0.004:
                    flag('a_door', p, 'in the doorway at %s (to %s)' % (d['c'], d['to']))
                    break
            if len(room.doors) >= 2:
                others = [(q.node, q.fp) for q in pcs if q is not p and solid(q)]
                clr0 = room.clearance(others)
                for a, b, line in room.lanes(clr0):
                    dd = line.distance(p.fp)
                    if dd < R_BODY:
                        flag('a_lane', p, '%.2f m from the line between the openings to %s and %s'
                             % (dd, room.doors[a]['to'], room.doors[b]['to']))
                        break
                if solid(p) or plant:
                    clr1 = room.clearance(others + [(p.node, p.fp)])
                    for cls, Rp in (('a_block', 0.30), ('a_squeeze', 0.40)):
                        j0 = room.joined(clr0, Rp)
                        j1 = room.joined(clr1, Rp)
                        cut = [(a, b) for a in range(len(j0)) for b in range(a + 1, len(j0))
                               if j0[a] and j0[a] == j0[b] and (j1[a] != j1[b] or not j1[a])]
                        if cut:
                            a, b = cut[0]
                            flag(cls, p, 'no %.1f m passage left between the openings to %s and %s'
                                 % (2 * Rp, room.doors[a]['to'], room.doors[b]['to']))
            # ---- c: chairs and their tables
            if chair:
                if p.kind == 'chair':
                    tabs = [q for q in pcs if q.kind in ('table_round', 'table_dining')]
                else:
                    tabs = [q for q in pcs if q.kind == 'desk']
                near = min(tabs, key=lambda q: q.fp.distance(Point(p.at))) if tabs else None
                gap_c = near.fp.distance(Point(p.at)) if near else 9.0
                if near is None or gap_c > 0.9:
                    flag('c_orphan', p, 'nearest %s %.2f m away' % ('table' if p.kind == 'chair' else 'desk', gap_c))
                else:
                    f = fwd(p.rot)
                    if p.kind == 'chair':
                        if near.kind == 'table_dining':
                            # the long table's spine: a chair on a long side faces the nearest point of it
                            Lh = max(0.0, (max(near.box['size']) - min(near.box['size'])) / 2)
                            ax = fwd(near.rot - 90.0) if near.bb[4] - near.bb[1] > near.bb[3] - near.bb[0] else fwd(near.rot)
                            t = max(-Lh, min(Lh, (p.at[0] - near.at[0]) * ax[0] + (p.at[1] - near.at[1]) * ax[1]))
                            tgt = (near.at[0] + ax[0] * t, near.at[1] + ax[1] * t)
                        else:
                            tgt = near.at
                    else:
                        eq = [q for q in pcs if q.kind == 'desk_equipment']
                        e = min(eq, key=lambda q: math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1])) if eq else None
                        tgt = e.at if e and math.hypot(e.at[0] - p.at[0], e.at[1] - p.at[1]) < 1.6 else \
                            near.fp.exterior.interpolate(near.fp.exterior.project(Point(p.at))).coords[0]
                    v = (tgt[0] - p.at[0], tgt[1] - p.at[1])
                    if math.hypot(*v) > 0.05:
                        ang = abs((math.degrees(math.atan2(v[1], v[0])) - p.rot + 180) % 360 - 180)
                        p.face = ang
                        if ang > 35.0:
                            flag('c_facing', p, '%.0f deg off the line to its %s' % (ang, near.kind))
                    over = p.mesh.intersection(near.fp)
                    depth = 0.0
                    if over.area > 1e-4:
                        depth = max(((c[0] - p.at[0]) * f[0] + (c[1] - p.at[1]) * f[1]) for c in over.convex_hull.exterior.coords) - \
                            min(((c[0] - p.at[0]) * f[0] + (c[1] - p.at[1]) * f[1]) for c in over.convex_hull.exterior.coords)
                    p.depth = depth
                    if near.fp.contains(Point(p.at)) or depth > 0.25:
                        flag('c_through', p, 'the %s reaches %.2f m over it' % (near.kind, depth))
                    gap = near.fp.distance(p.mesh)
                    p.gap = gap
                    if gap > 0.30:
                        flag('c_far', p, '%.2f m clear of its %s' % (gap, near.kind))
            if table:
                def within(kinds, dmax):
                    return [q for q in pcs if q.kind in kinds and p.fp.distance(Point(q.at)) < dmax]
                if p.kind == 'table_dining' and len(within(('chair',), 0.9)) != 4:
                    flag('c_set', p, '%d chairs at the long table' % len(within(('chair',), 0.9)))
                if p.kind == 'table_round' and len(within(('chair',), 0.9)) < 2:
                    flag('c_set', p, '%d chairs at the round table' % len(within(('chair',), 0.9)))
                if p.kind == 'desk' and not within(('office_chair',), 0.9):
                    flag('c_set', p, 'a desk with no chair')
                if p.kind == 'table_coffee' and not within(('sofa', 'loveseat'), 2.6):
                    flag('c_set', p, 'a coffee table with no sofa')
    return flags, stats


def diff(a, b):
    """Nodes added, gone and moved between two furniture directories."""
    tot = {}
    for fn in sorted(os.listdir(b)):
        if not fn.endswith('.glb') or not os.path.exists(os.path.join(a, fn)):
            continue
        A, B = glb_nodes(os.path.join(a, fn)), glb_nodes(os.path.join(b, fn))
        IA = {p['node']: p['kind'] for u in json.load(open(os.path.join(a, 'index.json')))['levels'][fn[:-4]]['units'].values()
              for p in u['pieces']}
        IB = {p['node']: p['kind'] for u in json.load(open(os.path.join(b, 'index.json')))['levels'][fn[:-4]]['units'].values()
              for p in u['pieces']}
        row = {}
        for n in set(A) | set(B):
            k = IB.get(n) or IA.get(n) or '?'
            if n not in B:
                what = 'gone'
            elif n not in A:
                what = 'new'
            else:
                p, q = A[n], B[n]
                same = math.hypot(p['at'][0] - q['at'][0], p['at'][1] - q['at'][1]) < 0.002 and abs(p['z'] - q['z']) < 0.002 \
                    and abs((p['rot'] - q['rot'] + 180) % 360 - 180) < 0.2
                size = max(abs(u - v) for u, v in zip(p['bb'], q['bb'])) < 0.005
                what = 'same' if same and size else ('moved' if not same else 'reshaped')
            row.setdefault(k, {}).setdefault(what, []).append(n)
        tot[fn[:-4]] = row
    return tot


def main():
    av = sys.argv[1:]
    if '--diff' in av:
        i = av.index('--diff')
        T = diff(av[i + 1], av[i + 2])
        kinds = sorted({k for r in T.values() for k in r})
        print('%-18s %6s %6s %6s %6s %6s' % ('kind', 'same', 'moved', 'reshpd', 'gone', 'new'))
        for k in kinds:
            c = [sum(len(r.get(k, {}).get(w, [])) for r in T.values()) for w in ('same', 'moved', 'reshaped', 'gone', 'new')]
            print('%-18s %6d %6d %6d %6d %6d' % ((k,) + tuple(c)))
        if '--json' in av:
            json.dump(T, open(av[av.index('--json') + 1], 'w'), indent=1)
        return
    furn = av[av.index('--furn') + 1] if '--furn' in av else os.path.join(REPO, 'web', 'interior', 'furn')
    meta = av[av.index('--meta') + 1] if '--meta' in av else os.path.join(REPO, 'web', 'plan_meta')
    want = av[av.index('--levels') + 1].split(',') if '--levels' in av else None
    R = json.load(open(ROOMS))
    index = json.load(open(os.path.join(furn, 'index.json')))
    Z = {l['level']: l['z'] for l in json.load(open(os.path.join(REPO, 'blender', 'plans', 'plan.json')))['levels']}
    table = {}
    allflags = []
    tot = dict(plants=0, chairs=0, tables=0, missing=0)
    for lv in sorted(index['levels']):
        if want and lv not in want:
            continue
        flags, st = audit_level(lv, furn, meta, R, index, Z[lv])
        for k in tot:
            tot[k] += st[k]
        row = {}
        seen = set()
        for cls, p, d in flags:
            row.setdefault(cls, set()).add(p.node)
            if cls not in ('a_free_pot',):
                seen.add(p.node)
            allflags.append(dict(level=lv, unit=p.unit, cls=cls, node=p.node, kind=p.kind, room=p.room, drawn=p.drawn,
                                 at=[round(p.at[0], 3), round(p.at[1], 3)], rot=round(p.rot, 1), detail=d))
        table[lv] = {c: len(s) for c, s in row.items()}
        table[lv]['any'] = len(seen)
        table[lv]['n'] = st['plants'] + st['chairs'] + st['tables']
    cols = [c for c in CLASSES] + ['any', 'n']
    print('furniture: %s   (%d plants, %d chairs, %d tables; %d index pieces missing from the files)'
          % (furn, tot['plants'], tot['chairs'], tot['tables'], tot['missing']))
    print('%-5s' % 'level' + ''.join('%11s' % c for c in cols))
    for lv, row in table.items():
        print('%-5s' % lv + ''.join('%11d' % row.get(c, 0) for c in cols))
    print('%-5s' % 'all' + ''.join('%11d' % sum(r.get(c, 0) for r in table.values()) for c in cols))
    # the same, by what the piece is
    bykind = {}
    for f in allflags:
        g = 'plant' if f['kind'] in PLANTS else 'chair' if f['kind'] in CHAIRS else 'table' if f['kind'] in TABLES else \
            'pouf' if f['kind'] in SEATS else 'decor'
        g += ' drawn' if f['drawn'] else ' added'
        bykind.setdefault(g, {}).setdefault(f['cls'], set()).add(f['node'])
    print()
    print('%-12s' % 'what' + ''.join('%11s' % c for c in CLASSES))
    for g in sorted(bykind):
        print('%-12s' % g + ''.join('%11d' % len(bykind[g].get(c, ())) for c in CLASSES))
    if '--json' in av:
        json.dump(allflags, open(av[av.index('--json') + 1], 'w'), indent=1)
    if '--list' in av:
        n = int(av[av.index('--list') + 1])
        for c in CLASSES:
            rows = [f for f in allflags if f['cls'] == c]
            if rows:
                print('\n%s (%d)' % (c, len(rows)))
                for f in rows[:n]:
                    print('  %s %-5s %-44s %s %s' % (f['level'], f['room'], f['node'], f['at'], f['detail']))


if __name__ == '__main__':
    main()
