// Chrome records MP4 in fragments, and the length in its header is wrong. remux() writes a normal MP4 instead: one video track,
// sample tables, the real length, and the video data after the header (so that it can start playing before it is loaded).
// fps: give every frame exactly 1/fps second (the reel is recorded at half speed, so that the encoder never drops a frame).
function remux(b, FPS) {
  const CONT = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'mvex', 'edts', 'dinf', 'moof', 'traf']);
  function parse(s, e) { const out = []; for (let p = s; p + 8 <= e;) { let size = b.readUInt32BE(p), h = 8; const type = b.toString('latin1', p + 4, p + 8); if (size === 1) { size = Number(b.readBigUInt64BE(p + 8)); h = 16; } if (size === 0) size = e - p;
    out.push(CONT.has(type) ? { type, at: p, kids: parse(p + h, p + size) } : { type, at: p, data: b.subarray(p + h, p + size) }); p += size; } return out; }
  const box = (type, payload) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + payload.length); h.write(type, 4, 'latin1'); return Buffer.concat([h, payload]); };
  const full = (type, v, flags, payload) => { const h = Buffer.alloc(4); h.writeUInt32BE((v << 24) | flags); return box(type, Buffer.concat([h, payload])); };
  const ser = n => n.kids ? box(n.type, Buffer.concat(n.kids.map(ser))) : box(n.type, n.data);
  const find = (list, ...path) => { let n = { kids: list }; for (const t of path) { n = n.kids.find(k => k.type === t); if (!n) return null; } return n; };
  const top = parse(0, b.length), moov = find(top, 'moov'), trak = find(moov.kids, 'trak'), trex = find(moov.kids, 'mvex', 'trex');
  const tx = trex ? { dur: trex.data.readUInt32BE(12), size: trex.data.readUInt32BE(16), flags: trex.data.readUInt32BE(20) } : { dur: 0, size: 0, flags: 0 };
  // every sample of every fragment: where its bytes are, how long it lasts, if it is a key frame, its composition offset
  const S = [];
  for (const moof of top.filter(n => n.type === 'moof')) for (const traf of moof.kids.filter(k => k.type === 'traf')) {
    const tf = find(traf.kids, 'tfhd').data, ff = tf.readUInt32BE(0) & 0xffffff; let q = 8, base = moof.at, dDur = tx.dur, dSize = tx.size, dFlags = tx.flags;
    if (ff & 1) { base = Number(tf.readBigUInt64BE(q)); q += 8; } if (ff & 2) q += 4; if (ff & 8) { dDur = tf.readUInt32BE(q); q += 4; } if (ff & 0x10) { dSize = tf.readUInt32BE(q); q += 4; } if (ff & 0x20) { dFlags = tf.readUInt32BE(q); q += 4; }
    for (const tr of traf.kids.filter(k => k.type === 'trun')) {
      const d = tr.data, v = d[0], rf = d.readUInt32BE(0) & 0xffffff, n = d.readUInt32BE(4); let r = 8, off = base, first = null;
      if (rf & 1) { off = base + d.readInt32BE(r); r += 4; } if (rf & 4) { first = d.readUInt32BE(r); r += 4; }
      for (let i = 0; i < n; i++) { let dur = dDur, size = dSize, flags = i === 0 && first != null ? first : dFlags, cto = 0;
        if (rf & 0x100) { dur = d.readUInt32BE(r); r += 4; } if (rf & 0x200) { size = d.readUInt32BE(r); r += 4; } if (rf & 0x400) { flags = d.readUInt32BE(r); r += 4; } if (rf & 0x800) { cto = v ? d.readInt32BE(r) : d.readUInt32BE(r); r += 4; }
        S.push({ off, size, dur, key: !(flags & 0x10000), cto }); off += size; }
    }
  }
  if (FPS) { const md = find(trak.kids, 'mdia', 'mdhd').data, sc = md[0] ? md.readUInt32BE(20) : md.readUInt32BE(12); for (const s of S) s.dur = Math.round(sc / +FPS); }
  // sample tables
  const u32 = a => { const o = Buffer.alloc(4 * a.length); a.forEach((x, i) => o.writeUInt32BE(x >>> 0, 4 * i)); return o; };
  const runs = []; for (const s of S) { const l = runs[runs.length - 1]; if (l && l[1] === s.dur) l[0]++; else runs.push([1, s.dur]); }
  const stts = full('stts', 0, 0, u32([runs.length, ...runs.flat()]));
  const keys = S.map((s, i) => s.key ? i + 1 : 0).filter(Boolean), stss = full('stss', 0, 0, u32([keys.length, ...keys]));
  const hasCto = S.some(s => s.cto); const cr = []; if (hasCto) for (const s of S) { const l = cr[cr.length - 1]; if (l && l[1] === s.cto) l[0]++; else cr.push([1, s.cto]); }
  const ctts = hasCto ? full('ctts', S.some(s => s.cto < 0) ? 1 : 0, 0, u32([cr.length, ...cr.flat()])) : null;
  const stsz = full('stsz', 0, 0, u32([0, S.length, ...S.map(s => s.size)])), stsc = full('stsc', 0, 0, u32([1, 1, 1, 1]));
  const stbl = find(trak.kids, 'mdia', 'minf', 'stbl'), stsd = find(stbl.kids, 'stsd');
  const total = S.reduce((a, s) => a + s.dur, 0), mdhd = find(trak.kids, 'mdia', 'mdhd').data, mv = find(moov.kids, 'mvhd').data;
  const scaleOf = d => d[0] ? d.readUInt32BE(20) : d.readUInt32BE(12), setDur = (d, at0, at1, v) => { if (d[0]) d.writeBigUInt64BE(BigInt(v), at1); else d.writeUInt32BE(v, at0); };
  const mediaScale = scaleOf(mdhd), movieScale = scaleOf(mv), movieDur = Math.round(total * movieScale / mediaScale);
  setDur(mdhd, 16, 24, total); setDur(mv, 16, 24, movieDur); setDur(find(trak.kids, 'tkhd').data, 20, 28, movieDur);
  moov.kids = moov.kids.filter(k => k.type !== 'mvex');
  const build = offset => { stbl.kids = [stsd, { type: 'stts', data: stts.subarray(8) }, ...(ctts ? [{ type: 'ctts', data: ctts.subarray(8) }] : []), { type: 'stss', data: stss.subarray(8) }, { type: 'stsc', data: stsc.subarray(8) }, { type: 'stsz', data: stsz.subarray(8) },
    { type: 'stco', data: full('stco', 0, 0, u32([S.length, ...S.map((s, i) => offset + S.slice(0, i).reduce((a, x) => a + x.size, 0))])).subarray(8) }]; return ser(moov); };
  const ftyp = box('ftyp', Buffer.concat([Buffer.from('isom', 'latin1'), u32([512]), Buffer.from('isomiso2avc1mp41', 'latin1')]));
  let head = ftyp.length + build(0).length + 8; const moovOut = build(head);       // stco is fixed size, so the second build keeps the same length
  const mdat = box('mdat', Buffer.concat(S.map(s => b.subarray(s.off, s.off + s.size))));
  return { mp4: Buffer.concat([ftyp, moovOut, mdat]), frames: S.length, keys: keys.length, seconds: total / mediaScale };
}
module.exports = { remux };
// node remux.js in.mp4 out.mp4 [fps]
if (require.main === module) {
  const fs = require('fs'), [IN, OUT, FPS] = process.argv.slice(2), r = remux(fs.readFileSync(IN), FPS);
  fs.writeFileSync(OUT, r.mp4); console.log(`${r.frames} frames, ${r.keys} key frames, ${r.seconds.toFixed(2)} s`);
}
