# Turn a MediaRecorder fragmented MP4 into a plain, seekable MP4 (moov first, one sample per chunk).
import struct, sys
src, dst = sys.argv[1], sys.argv[2]
f = open(src, 'rb').read()

def boxes(o, e):
    while o < e:
        sz, ty = struct.unpack('>I4s', f[o:o + 8]); hs = 8
        if sz == 1: sz = struct.unpack('>Q', f[o + 8:o + 16])[0]; hs = 16
        if sz == 0: sz = e - o
        yield ty.decode('latin1'), o, sz, hs
        o += sz
def kids(o, sz, hs): return list(boxes(o + hs, o + sz))
def one(lst, t): return next(x for x in lst if x[0] == t)
def raw(b): return f[b[1]:b[1] + b[2]]
def box(t, payload): return struct.pack('>I4s', 8 + len(payload), t.encode()) + payload
def fbox(t, ver, flags, payload): return box(t, struct.pack('>I', (ver << 24) | flags) + payload)

top = list(boxes(0, len(f)))
moov = one(top, 'moov'); mk = kids(*moov[1:])
mvhd = one(mk, 'mvhd'); mts = struct.unpack('>I', f[mvhd[1] + 12 + (16 if f[mvhd[1] + 8] == 1 else 8):][:4])[0]
T = {}
for tr in [k for k in mk if k[0] == 'trak']:
    tk = kids(*tr[1:]); tkhd = one(tk, 'tkhd'); v1 = f[tkhd[1] + 8] == 1
    tid = struct.unpack('>I', f[tkhd[1] + 12 + (16 if v1 else 8):][:4])[0]
    mdia = one(tk, 'mdia'); mdk = kids(*mdia[1:]); mdhd = one(mdk, 'mdhd'); hdlr = one(mdk, 'hdlr')
    minf = one(mdk, 'minf'); mik = kids(*minf[1:]); stbl = one(mik, 'stbl'); stsd = one(kids(*stbl[1:]), 'stsd')
    mv1 = f[mdhd[1] + 8] == 1; ts = struct.unpack('>I', f[mdhd[1] + 12 + (16 if mv1 else 8):][:4])[0]
    T[tid] = dict(tkhd=tkhd, mdhd=mdhd, hdlr=hdlr, mik=[k for k in mik if k[0] != 'stbl'], stsd=stsd, ts=ts,
                  vid=raw(hdlr)[16:20] == b'vide', s=[], d_dur=0, d_size=0, d_flags=0)
mvex = one(mk, 'mvex')
for k in kids(*mvex[1:]):
    if k[0] == 'trex':
        tid, _, dd, ds, dfl = struct.unpack('>IIIII', f[k[1] + 12:k[1] + 32]); T[tid].update(d_dur=dd, d_size=ds, d_flags=dfl)
for b in top:
    if b[0] != 'moof': continue
    moof_o = b[1]
    for traf in [k for k in kids(*b[1:]) if k[0] == 'traf']:
        tk = kids(*traf[1:]); th = one(tk, 'tfhd')[1]
        fl = struct.unpack('>I', f[th + 8:th + 12])[0] & 0xffffff; tid = struct.unpack('>I', f[th + 12:th + 16])[0]; t = T[tid]; p = th + 16
        base = moof_o
        if fl & 1: base = struct.unpack('>Q', f[p:p + 8])[0]; p += 8
        if fl & 2: p += 4
        dd, ds, dfl = t['d_dur'], t['d_size'], t['d_flags']
        if fl & 8: dd = struct.unpack('>I', f[p:p + 4])[0]; p += 4
        if fl & 0x10: ds = struct.unpack('>I', f[p:p + 4])[0]; p += 4
        if fl & 0x20: dfl = struct.unpack('>I', f[p:p + 4])[0]; p += 4
        for k in tk:
            if k[0] != 'trun': continue
            q = k[1] + 8; ver = f[q]; tfl = struct.unpack('>I', f[q:q + 4])[0] & 0xffffff; n = struct.unpack('>I', f[q + 4:q + 8])[0]; q += 8
            off = 0; ffl = None
            if tfl & 1: off = struct.unpack('>i', f[q:q + 4])[0]; q += 4
            if tfl & 4: ffl = struct.unpack('>I', f[q:q + 4])[0]; q += 4
            pos = base + off
            for i in range(n):
                d, s, sf, c = dd, ds, dfl, 0
                if tfl & 0x100: d = struct.unpack('>I', f[q:q + 4])[0]; q += 4
                if tfl & 0x200: s = struct.unpack('>I', f[q:q + 4])[0]; q += 4
                if tfl & 0x400: sf = struct.unpack('>I', f[q:q + 4])[0]; q += 4
                elif i == 0 and ffl is not None: sf = ffl
                if tfl & 0x800: c = struct.unpack('>i' if ver else '>I', f[q:q + 4])[0]; q += 4
                t['s'].append((pos, s, d, c, not (sf & 0x10000))); pos += s
# optional: drop the first N seconds of audio (MediaRecorder starts audio before the first video frame)
skip = float(sys.argv[3]) if len(sys.argv) > 3 else 0
for tid, t in T.items():
    if t['vid'] or not skip: continue
    acc = 0; k = 0
    while k < len(t['s']) and acc + t['s'][k][2] / t['ts'] <= skip + 1e-6: acc += t['s'][k][2] / t['ts']; k += 1
    t['s'] = t['s'][k:]; print('audio skipped', round(acc, 3), 's')
# build
def rle(vals):
    out = []
    for v in vals:
        if out and out[-1][1] == v: out[-1][0] += 1
        else: out.append([1, v])
    return out
def build(offsets):
    tr = b''; movie = 0
    for tid, t in T.items():
        S = t['s']; dur = sum(x[2] for x in S); movie = max(movie, dur / t['ts'])
        stts = rle([x[2] for x in S]); st = fbox('stts', 0, 0, struct.pack('>I', len(stts)) + b''.join(struct.pack('>II', a, b) for a, b in stts))
        st = raw(t['stsd']) + st
        if t['vid']:
            ss = [i + 1 for i, x in enumerate(S) if x[4]]; st += fbox('stss', 0, 0, struct.pack('>I', len(ss)) + b''.join(struct.pack('>I', i) for i in ss))
        if any(x[3] for x in S):
            ct = rle([x[3] for x in S]); st += fbox('ctts', 1, 0, struct.pack('>I', len(ct)) + b''.join(struct.pack('>Ii', a, b) for a, b in ct))
        st += fbox('stsc', 0, 0, struct.pack('>IIII', 1, 1, 1, 1))
        st += fbox('stsz', 0, 0, struct.pack('>II', 0, len(S)) + b''.join(struct.pack('>I', x[1]) for x in S))
        st += fbox('co64', 0, 0, struct.pack('>I', len(S)) + b''.join(struct.pack('>Q', o) for o in offsets[tid]))
        minf = box('minf', b''.join(raw(k) for k in t['mik']) + box('stbl', st))
        mdhd = bytearray(raw(t['mdhd'])); v1 = mdhd[8] == 1
        if v1: mdhd[32:40] = struct.pack('>Q', dur)
        else: mdhd[24:28] = struct.pack('>I', dur)
        tkhd = bytearray(raw(t['tkhd'])); tv1 = tkhd[8] == 1; md = int(dur / t['ts'] * mts)
        if tv1: tkhd[36:44] = struct.pack('>Q', md)
        else: tkhd[28:32] = struct.pack('>I', md)
        tr += box('trak', bytes(tkhd) + box('mdia', bytes(mdhd) + raw(t['hdlr']) + minf))
    mv = bytearray(raw(mvhd)); v1 = mv[8] == 1; md = int(movie * mts)
    if v1: mv[32:40] = struct.pack('>Q', md)
    else: mv[24:28] = struct.pack('>I', md)
    return box('moov', bytes(mv) + tr), movie
ftyp = box('ftyp', b'isom' + struct.pack('>I', 512) + b'isomiso2avc1mp41')
order = sorted([(x[0], tid, i) for tid, t in T.items() for i, x in enumerate(t['s'])])
dummy = {tid: [0] * len(t['s']) for tid, t in T.items()}
moov_b, movie = build(dummy)
data_start = len(ftyp) + len(moov_b) + 16
offs = {tid: [0] * len(t['s']) for tid, t in T.items()}; chunks = []; cur = data_start
for _, tid, i in order:
    x = T[tid]['s'][i]; offs[tid][i] = cur; chunks.append(f[x[0]:x[0] + x[1]]); cur += x[1]
moov_b, movie = build(offs)
mdat_len = cur - data_start
with open(dst, 'wb') as o:
    o.write(ftyp); o.write(moov_b); o.write(struct.pack('>I4sQ', 1, b'mdat', mdat_len + 16)); [o.write(c) for c in chunks]
print('ok', round(movie, 2), 's', {tid: len(t['s']) for tid, t in T.items()}, 'keyframes', sum(1 for x in T[2]['s'] if x[4]) if 2 in T else '?')
