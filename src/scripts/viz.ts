/* Sketsa canvas untuk kartu kapabilitas — desain orisinal, hidup sendiri:
   tiap sketsa mengalir terus (paket di bus layout, request sink ke hub,
   perakitan komponen design system, dasbor performa) dengan readout status
   monospace, DAN merespons posisi pointer di dalam kartu. Berhenti saat
   off-screen dan statis bila reduced-motion. */
type RGB = [number, number, number];
type Pt = { x: number; y: number } | null;
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, pt: Pt) => void;
type Sketch = () => Draw; /* pabrik: tiap host mendapat fase/keadaan sendiri */

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pc = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
pc!.canvas.width = pc!.canvas.height = 1;

const rgb = (v: string): RGB => {
  const c = getComputedStyle(root).getPropertyValue(v).trim();
  const ctx = pc!;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  if (c) ctx.fillStyle = c;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
};

let C = { fg: [0, 0, 0] as RGB, mute: [0, 0, 0] as RGB, brand: [0, 0, 0] as RGB };
const theme = () => { C = { fg: rgb('--foreground'), mute: rgb('--muted-foreground'), brand: rgb('--brand') }; };
theme();

const A = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const MONO = '"Geist Mono", ui-monospace, monospace';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const hex4 = () => Array.from({ length: 4 }, () => '0123456789abcdef'[(Math.random() * 16) | 0]).join('');
const readout = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number) => {
  ctx.font = '500 10px ' + MONO;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = A(C.mute, 0.6);
  ctx.fillText(text, x, y);
};

const sketches: Record<string, Sketch> = {
  /* Layout hidup: blok komponen menyusun diri ke 3 tata letak bergilir dengan
     garis sapuan, sementara paket inspeksi mengalir terus di bus horizontal —
     blok yang dilewati paket menyala. Readout penghitung lintasan di kiri bawah.
     Kursor menyorot blok terdekat dengan garis aksen */
  code() {
    /* tiap preset: [x, y, w, h] fraksi area dalam; 1 = blok aksen */
    const presets = [
      [[0, 0, 1, 0.16], [0, 0.22, 0.3, 0.78, 1], [0.36, 0.22, 0.62, 0.38], [0.36, 0.66, 0.3, 0.34], [0.7, 0.66, 0.28, 0.34]],
      [[0, 0, 0.62, 0.6, 1], [0.66, 0, 0.34, 0.6], [0, 0.66, 0.3, 0.34], [0.34, 0.66, 0.3, 0.34], [0.68, 0.66, 0.32, 0.34]],
      [[0, 0, 0.55, 0.55], [0.58, 0, 0.42, 1, 1], [0, 0.58, 0.26, 0.42], [0.29, 0.58, 0.26, 0.42]],
    ];
    const APPEAR = 0.17, GROW = 0.28, HOLD = 1.5, FADE = 0.3, SWEEP = 0.6;
    const per = presets.map((p) => p.length * APPEAR + SWEEP + 0.2 + HOLD + FADE);
    const CY = per.reduce((a, b) => a + b, 0);
    const ease = (u: number) => 1 - Math.pow(1 - u, 3);
    const pk: { u: number; v: number }[] = [];
    let last = 0, spawn = 0, passed = 0;
    return (ctx, w, h, t, pt) => {
      const dt = last ? Math.min(0.05, t - last) : 0;
      last = t;
      const m = Math.min(w, h) * 0.09;
      const iw = w - m * 2, ih = h - m * 2;
      let tt = t % CY, k = 0;
      while (tt > per[k]) { tt -= per[k]; k++; }
      const blocks = presets[k];
      const placed = Math.min(blocks.length, Math.floor(tt / APPEAR) + 1);
      const fade = 1 - clamp((tt - (per[k] - FADE)) / FADE, 0, 1);
      const sweepP = clamp((tt - blocks.length * APPEAR - 0.1) / SWEEP, -0.2, 1.2);
      const rects = blocks.map((b, i) => {
        const x = m + b[0] * iw, y = m + b[1] * ih, bw = b[2] * iw, bh = b[3] * ih;
        return { x, y, w: bw, h: bh, cx: x + bw / 2, cy: y + bh / 2, acc: b[4] === 1, i };
      });
      let hot = -1;
      if (pt) {
        let best = Infinity;
        for (const r of rects) { const d = Math.hypot(r.cx - pt.x, r.cy - pt.y); if (d < best) { best = d; hot = r.i; } }
      }
      /* bus aliran paket: garis horizontal menembus layout */
      const busY = m + ih * 0.56;
      ctx.strokeStyle = A(C.mute, 0.25);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(m, busY); ctx.lineTo(m + iw, busY); ctx.stroke();
      ctx.setLineDash([]);
      if (!reduce) {
        spawn -= dt;
        if (spawn <= 0) { spawn = 0.4 + Math.random() * 0.3; pk.push({ u: 0, v: 0.26 + Math.random() * 0.2 }); }
        for (let i = pk.length - 1; i >= 0; i--) {
          pk[i].u += pk[i].v * dt;
          if (pk[i].u > 1.04) { pk.splice(i, 1); passed++; }
        }
      }
      for (const r of rects) {
        if (r.i >= placed) continue;
        const g = ease(clamp((tt - r.i * APPEAR) / GROW, 0, 1));
        if (g <= 0) continue;
        const isHot = r.i === hot;
        const sw = Math.max(0, 1 - Math.abs(r.cx - (m + iw * sweepP)) / (iw * 0.09));
        /* paket yang sedang melewati blok membuatnya menyala */
        let flow = 0;
        for (const q of pk) flow = Math.max(flow, Math.max(0, 1 - Math.abs(r.cx - (m + iw * q.u)) / 26));
        let bw = r.w * (0.72 + 0.28 * g), bh = r.h * (0.72 + 0.28 * g);
        if (isHot) { bw += 3; bh += 3; }
        const x = r.cx - bw / 2, y = r.cy - bh / 2;
        ctx.globalAlpha = g * fade;
        ctx.fillStyle = A(r.acc || isHot ? C.brand : C.fg, (r.acc ? 0.14 : isHot ? 0.1 : 0.07) + flow * 0.08);
        ctx.strokeStyle = A(r.acc || isHot || sw > 0.3 ? C.brand : C.fg, (r.acc ? 0.85 : 0.2) + sw * 0.4 + flow * 0.5);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, Math.min(5, bh * 0.2)); else ctx.rect(x, y, bw, bh);
        ctx.fill(); ctx.stroke();
        if (bh > 22) {
          ctx.strokeStyle = A(r.acc ? C.brand : C.fg, 0.16);
          ctx.lineWidth = 1;
          const ly = y + bh * 0.34;
          ctx.beginPath(); ctx.moveTo(x + 5, ly); ctx.lineTo(x + bw - 5 - bw * 0.25, ly); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      /* paket: titik aksen + jejak pendek */
      for (const q of pk) {
        for (let s = 2; s >= 0; s--) {
          const uu = q.u - s * 0.018;
          if (uu < 0) continue;
          ctx.fillStyle = A(C.brand, s === 0 ? 0.95 : 0.32 / s);
          ctx.beginPath();
          ctx.arc(m + iw * uu, busY, s === 0 ? 2.3 : 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      /* garis sapuan aksen */
      if (sweepP > 0 && sweepP < 1) {
        ctx.strokeStyle = A(C.brand, 0.65 * fade);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(m + iw * sweepP, m - 3);
        ctx.lineTo(m + iw * sweepP, m + ih + 3);
        ctx.stroke();
      }
      readout(ctx, 'lint ' + passed, m, h - m * 0.4);
    };
  },
  /* Sistem orbit hidup: node permintaan berkeliling di dua cincin putus
     berlawanan; paket request meluncur dari node ke hub (dan respons kembali),
     hub menelan dengan riak, node kedip saat dihubungi, readout sinkron + tag
     hex bergilir. Kursor menandai node terdekat dengan cincin aksen */
  api() {
    const phase = Math.random() * Math.PI * 2;
    const BEACON = -Math.PI / 2;
    const pk: { from: number[]; to: number[]; p: number; v: number; back: boolean }[] = [];
    let last = 0, spawn = 0, sink = 0, tagT = -9, tag = '';
    return (ctx, w, h, t, pt) => {
      const dt = last ? Math.min(0.05, t - last) : 0;
      last = t;
      if (t - tagT > 4.5) { tagT = t; tag = hex4(); }
      const cx = w * 0.5, cy = h * 0.52;
      const R = Math.min(h * 0.38, w * 0.3);
      const rings: [number, number][] = [[R * 0.62, 0.1], [R, -0.08]];
      for (const [r, sp] of rings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * sp);
        ctx.setLineDash([3, 6]);
        ctx.strokeStyle = A(C.mute, 0.4);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([]);
      const nodes: { x: number; y: number; a: number }[] = [];
      for (let i = 0; i < 3; i++) {
        const a = phase + i * 2.094 + t * 0.5;
        nodes.push({ x: cx + Math.cos(a) * R * 0.62, y: cy + Math.sin(a) * R * 0.62, a });
      }
      for (let i = 0; i < 2; i++) {
        const a = -phase + i * 3.1416 + t * -0.34;
        nodes.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, a });
      }
      let hot = -1;
      if (pt) {
        let best = Infinity;
        nodes.forEach((n, i) => {
          const d = Math.hypot(n.x - pt.x, n.y - pt.y);
          if (d < best) { best = d; hot = i; }
        });
      }
      /* luncurkan paket: node→hub (request) atau hub→node (respons) */
      if (!reduce) {
        spawn -= dt;
        if (spawn <= 0 && nodes.length) {
          spawn = 0.55 + Math.random() * 0.6;
          const n = nodes[(Math.random() * nodes.length) | 0];
          const back = Math.random() < 0.3;
          pk.push({
            from: back ? [cx, cy] : [n.x, n.y],
            to: back ? [n.x, n.y] : [cx, cy],
            p: 0, v: 1.6 + Math.random() * 0.9, back,
          });
        }
        for (let i = pk.length - 1; i >= 0; i--) {
          pk[i].p += pk[i].v * dt;
          if (pk[i].p >= 1) { if (!pk[i].back) sink++; pk.splice(i, 1); }
        }
      }
      /* uplink beacon tetap samar */
      for (const n of nodes) {
        const d = Math.atan2(Math.sin(n.a - BEACON), Math.cos(n.a - BEACON));
        const near = Math.max(0, 1 - Math.abs(d) / 0.55);
        if (near > 0 && !reduce) {
          ctx.strokeStyle = A(C.brand, near * 0.3);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(n.x, n.y); ctx.stroke();
        }
      }
      /* hub bernapas */
      if (!reduce) {
        const p = (t * 0.6) % 1;
        ctx.strokeStyle = A(C.brand, (1 - p) * 0.4);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, cy, 6 + p * 13, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = A(C.brand, 0.95);
      ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
      /* node */
      for (const [i, n] of nodes.entries()) {
        const isHot = i === hot;
        const d = Math.atan2(Math.sin(n.a - BEACON), Math.cos(n.a - BEACON));
        const lit = Math.max(0, 1 - Math.abs(d) / 0.55);
        ctx.fillStyle = isHot || lit > 0 ? A(C.brand, isHot ? 0.95 : 0.6 + lit * 0.35) : A(C.fg, 0.7);
        ctx.beginPath(); ctx.arc(n.x, n.y, isHot ? 5 : 4, 0, Math.PI * 2); ctx.fill();
        if (isHot) {
          ctx.strokeStyle = A(C.brand, 0.75);
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.arc(n.x, n.y, 9, 0, Math.PI * 2); ctx.stroke();
        }
      }
      /* paket terbang + jejak */
      for (const q of pk) {
        const e = q.p * q.p * (3 - 2 * q.p);
        const x = q.from[0] + (q.to[0] - q.from[0]) * e;
        const y = q.from[1] + (q.to[1] - q.from[1]) * e;
        ctx.strokeStyle = A(C.brand, 0.3);
        ctx.lineWidth = 1.4;
        const e0 = Math.max(0, q.p - 0.1);
        const e0s = e0 * e0 * (3 - 2 * e0);
        ctx.beginPath();
        ctx.moveTo(q.from[0] + (q.to[0] - q.from[0]) * e0s, q.from[1] + (q.to[1] - q.from[1]) * e0s);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = A(q.back ? C.fg : C.brand, 0.95);
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      /* tanda beacon */
      ctx.fillStyle = A(C.brand, 0.8);
      ctx.fillRect(cx - 2, cy - R - 11, 4, 4);
      readout(ctx, 'sink ' + sink + ' · id ' + tag, w * 0.06, h - 10);
    };
  },
  /* Design system hidup: satu kartu komponen dirakit berulang — header,
     avatar, baris teks, tombol. Setelah jadi ia dipilih (kotak putus-putus
     dengan handle sudut) dan diberi garis ukur ala inspect. Kursor menyorot
     komponen terkecil di bawahnya; readout mencatat grid dan radius. */
  design() {
    const PER = 7;
    const ease = (u: number) => 1 - Math.pow(1 - u, 3);
    const at = (tt: number, start: number, dur = 0.5) => ease(clamp((tt - start) / dur, 0, 1));
    return (ctx, w, h, t, pt) => {
      const tt = reduce ? 3.4 : t % PER;
      const fade = reduce ? 1 : 1 - clamp((tt - (PER - 0.8)) / 0.8, 0, 1);
      const pad = Math.max(10, Math.min(w, h) * 0.09);
      const ax = pad;
      const ay = pad;
      const aw = w - pad * 2;
      const ah = h - pad * 2 - 15;
      const cw = aw * 0.64;
      const ch = ah * 0.92;
      const cx = ax + (aw - cw) / 2;
      const cy = ay + (ah - ch) / 2;
      const r = Math.max(4, ch * 0.05);

      const rr = (x: number, y: number, ww: number, hh: number, rad: number) => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, ww, hh, rad);
        else ctx.rect(x, y, ww, hh);
      };

      ctx.globalAlpha = fade;

      /* kartu komponen naik tipis saat dirakit */
      const grow = at(tt, 0.1, 0.55);
      ctx.save();
      ctx.translate(0, (1 - grow) * 8);

      rr(cx, cy, cw, ch, r);
      ctx.fillStyle = A(C.fg, 0.05);
      ctx.fill();
      ctx.strokeStyle = A(C.fg, 0.2);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* pita header tumbuh dari atas, dipotong bentuk kartu */
      const hv = at(tt, 0.45, 0.5);
      if (hv > 0) {
        ctx.save();
        rr(cx, cy, cw, ch, r);
        ctx.clip();
        const hh = ch * 0.24 * hv;
        ctx.fillStyle = A(C.brand, 0.12);
        ctx.fillRect(cx, cy, cw, hh);
        ctx.strokeStyle = A(C.brand, 0.28);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy + hh);
        ctx.lineTo(cx + cw, cy + hh);
        ctx.stroke();
        ctx.restore();
      }

      /* avatar + dua baris teks header */
      const av = at(tt, 0.7, 0.4);
      if (av > 0) {
        ctx.fillStyle = A(C.brand, 0.75 * av);
        ctx.beginPath();
        ctx.arc(cx + cw * 0.13, cy + ch * 0.12, ch * 0.055 * av, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = A(C.fg, 0.35 * av);
        ctx.fillRect(cx + cw * 0.22, cy + ch * 0.085, cw * 0.34 * av, 3);
        ctx.fillStyle = A(C.fg, 0.2 * av);
        ctx.fillRect(cx + cw * 0.22, cy + ch * 0.145, cw * 0.22 * av, 3);
      }

      /* dua baris isi yang memanjang */
      const l1 = at(tt, 0.95, 0.45);
      const l2 = at(tt, 1.1, 0.45);
      ctx.fillStyle = A(C.fg, 0.26);
      ctx.fillRect(cx + cw * 0.1, cy + ch * 0.4, cw * 0.62 * l1, 4);
      ctx.fillStyle = A(C.fg, 0.18);
      ctx.fillRect(cx + cw * 0.1, cy + ch * 0.52, cw * 0.44 * l2, 4);

      /* tombol pil */
      const btn = at(tt, 1.3, 0.4);
      if (btn > 0) {
        const bw = cw * 0.28 * btn;
        const bh = ch * 0.15;
        const bx = cx + cw * 0.9 - bw;
        const by = cy + ch * 0.74;
        rr(bx, by, bw, bh, bh / 2);
        ctx.fillStyle = A(C.brand, 0.16 * btn);
        ctx.fill();
        ctx.strokeStyle = A(C.brand, 0.7 * btn);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();

      /* pilihan: kotak putus-putus + empat handle sudut */
      const sel = at(tt, 1.75, 0.5);
      if (sel > 0) {
        const m = 4 + (1 - sel) * 6;
        ctx.strokeStyle = A(C.brand, 0.85 * sel);
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -t * 12;
        rr(cx - m, cy - m, cw + m * 2, ch + m * 2, r + 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = A(C.brand, 0.9 * sel);
        const hs = 3.5;
        const corners: [number, number][] = [
          [cx - m, cy - m], [cx + cw + m, cy - m],
          [cx - m, cy + ch + m], [cx + cw + m, cy + ch + m],
        ];
        for (const c of corners) ctx.fillRect(c[0] - hs / 2, c[1] - hs / 2, hs, hs);
      }

      /* ukuran jarak kiri ala inspect */
      const dim = at(tt, 2.1, 0.5);
      const x1 = ax + 2;
      const x2 = cx - 8;
      if (dim > 0.05 && x2 - x1 > 20) {
        const mx = x1 + (x2 - x1) * dim;
        const my = cy + ch * 0.5;
        ctx.strokeStyle = A(C.mute, 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx, my); ctx.lineTo(x2, my);
        ctx.moveTo(x1, my - 4); ctx.lineTo(x1, my + 4);
        ctx.moveTo(x2, my - 4); ctx.lineTo(x2, my + 4);
        ctx.stroke();
        ctx.fillStyle = A(C.mute, 0.6);
        ctx.beginPath();
        ctx.moveTo(mx, my - 3); ctx.lineTo(mx + 4, my); ctx.lineTo(mx, my + 3);
        ctx.fill();
        if (dim > 0.9) readout(ctx, '24', x1, my - 6);
      }

      /* sorotan kursor: komponen terkecil di bawah pointer */
      if (pt && pt.x > cx && pt.x < cx + cw && pt.y > cy && pt.y < cy + ch) {
        const boxes: [number, number, number, number][] = [
          [cx, cy, cw, ch * 0.24],
          [cx + cw * 0.08, cy + ch * 0.34, cw * 0.74, ch * 0.28],
          [cx + cw * 0.56, cy + ch * 0.7, cw * 0.36, ch * 0.24],
        ];
        let pick = boxes[0];
        for (const b of boxes) {
          if (pt.x > b[0] && pt.x < b[0] + b[2] && pt.y > b[1] && pt.y < b[1] + b[3]) pick = b;
        }
        ctx.strokeStyle = A(C.brand, 0.9);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(pick[0], pick[1], pick[2], pick[3]);
      }

      ctx.globalAlpha = 1;
      readout(ctx, 'komponen · grid 8', ax, h - 8);
    };
  },
  /* Dasbor performa hidup: cincin skor ala audit yang terisi sekali lalu
     berdenyut di ujungnya, ditemani histogram frame-time yang mengalir —
     batang di atas anggaran menyala aksen. Kursor jadi probe per batang. */
  perf() {
    const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);
    return (ctx, w, h, t, pt) => {
      const pad = Math.max(10, Math.min(w, h) * 0.09);
      const x0 = pad;
      const aw = w - pad * 2;
      const ah = h - pad * 2 - 15;
      const R = Math.min(ah * 0.44, aw * 0.2);
      const gx = x0 + R + 1;
      const gy = pad + ah * 0.5;
      const A0 = Math.PI * 0.75;
      const SWEEP = Math.PI * 1.5;
      const score = reduce ? 0.98 : easeOut(clamp(t / 1.4, 0, 1)) * 0.98;

      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, R * 0.1);
      ctx.strokeStyle = A(C.mute, 0.16);
      ctx.beginPath();
      ctx.arc(gx, gy, R, A0, A0 + SWEEP);
      ctx.stroke();

      if (score > 0.002) {
        ctx.strokeStyle = A(C.brand, 0.9);
        ctx.beginPath();
        ctx.arc(gx, gy, R, A0, A0 + SWEEP * score);
        ctx.stroke();
      }

      /* titik di ujung busur berdenyut */
      const ang = A0 + SWEEP * score;
      const pulse = reduce ? 0 : Math.sin(t * 2.4) * R * 0.012;
      ctx.fillStyle = A(C.brand, 0.9);
      ctx.beginPath();
      ctx.arc(gx + Math.cos(ang) * R, gy + Math.sin(ang) * R, Math.max(1.6, R * 0.055 + pulse), 0, Math.PI * 2);
      ctx.fill();

      /* angka skor */
      const fs = Math.max(13, Math.round(R * 0.58));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${fs}px "Geist", ui-sans-serif, sans-serif`;
      ctx.fillStyle = A(C.fg, 0.92);
      ctx.fillText(String(Math.round(score * 100)), gx, gy - fs * 0.1);
      ctx.font = '500 9px ' + MONO;
      ctx.fillStyle = A(C.mute, 0.7);
      ctx.fillText('skor', gx, gy + fs * 0.55);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      /* histogram frame-time di kanan */
      const bx = gx + R + pad * 1.1;
      const bw = w - pad - bx;
      if (bw > 46) {
        const bh = ah * 0.74;
        const by = pad + (ah - bh) * 0.5;
        const budget = 16.7;
        const maxMs = 26;
        const budgetY = by + bh - (budget / maxMs) * bh;

        ctx.setLineDash([2, 4]);
        ctx.strokeStyle = A(C.mute, 0.32);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bx, budgetY); ctx.lineTo(bx + bw, budgetY); ctx.stroke();
        ctx.setLineDash([]);

        const step = Math.max(5, Math.round(bw / 46));
        const barW = Math.max(2, step - 3);
        const sample = (x: number) =>
          9 + 5 * Math.sin(x * 0.055 - t * 2.4)
          + 2.6 * Math.sin(x * 0.021 + t * 1.4)
          + 1.4 * Math.sin(x * 0.16 - t * 4.1);
        let sum = 0;
        let count = 0;
        let hot = -1;
        for (let x = bx; x < bx + bw; x += step) {
          const v = clamp(sample(x), 4, maxMs);
          sum += v;
          count++;
          const hgt = (v / maxMs) * bh;
          ctx.fillStyle = v > budget ? A(C.brand, 0.8) : A(C.fg, 0.24);
          ctx.fillRect(x, by + bh - hgt, barW, hgt);
          if (pt && pt.x >= x && pt.x < x + step && pt.y >= by - 6 && pt.y <= by + bh) hot = x;
        }

        /* probe kursor */
        if (hot >= 0) {
          const mid = hot + step / 2;
          const v = clamp(sample(hot), 4, maxMs);
          ctx.strokeStyle = A(C.brand, 0.5);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(mid, by); ctx.lineTo(mid, by + bh); ctx.stroke();
          ctx.font = '500 9px ' + MONO;
          ctx.fillStyle = A(C.brand, 0.9);
          ctx.fillText(v.toFixed(0) + ' ms', Math.min(hot + 4, bx + bw - 28), by - 4);
        }

        const avg = count ? sum / count : 0;
        const fps = avg > 0 ? Math.round(1000 / avg) : 0;
        ctx.lineCap = 'butt';
        readout(ctx, fps + ' fps · ' + avg.toFixed(1) + ' ms', x0, h - 8);
      } else {
        ctx.lineCap = 'butt';
        readout(ctx, 'skor ' + Math.round(score * 100), x0, h - 8);
      }
    };
  },
  /* Sampul proyek: tekstur grid halus + bracket pojok (aksen) di belakang monogram (statis) */
  cover() {
    return (ctx, w, h) => {
    ctx.strokeStyle = A(C.mute, 0.16);
    ctx.lineWidth = 1;
    for (let x = 28; x < w; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 28; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const i = 10, l = 13;
    ctx.strokeStyle = A(C.brand, 0.65);
    ctx.lineWidth = 1.5;
    const corners: [number, number, number, number][] = [
      [i, i + l, i, i], [i, i, i + l, i],
      [w - i - l, i, w - i, i], [w - i, i, w - i, i + l],
      [i, h - i - l, i, h - i], [i, h - i, i + l, h - i],
      [w - i - l, h - i, w - i, h - i], [w - i, h - i - l, w - i, h - i],
    ];
    for (const [x1, y1, x2, y2] of corners) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    };
  },
};

const canvases = Array.from(document.querySelectorAll<HTMLElement>('[data-viz]'));
if (canvases.length) {
  /* Posisi kursor per host (relatif kanvas) */
  const pts = new Map<HTMLElement, Pt>();
  const painters = canvases.map((host) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d')!;
    const make = sketches[host.dataset.viz ?? ''];
    const draw = make ? make() : null;
    host.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      pts.set(host, { x: e.clientX - r.left, y: e.clientY - r.top });
    });
    host.addEventListener('pointerleave', () => pts.set(host, null));
    return { host, canvas, ctx, draw };
  }).filter((p) => p.draw);

  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;

  const render = (t: number) => painters.forEach(({ host, canvas, ctx, draw }) => {
    if (!draw) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / w || 1, 0, 0, canvas.height / h || 1, 0, 0);
    draw(ctx, w, h, t, pts.get(host) ?? null);
  });

  const size = () => {
    painters.forEach(({ canvas }) => {
      const r = canvas.parentElement!.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const d = Math.min(devicePixelRatio || 1, 2);
      canvas.width = r.width * d; canvas.height = r.height * d;
      canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    });
    /* Ukuran ulang mengosongkan kanvas: gambar ulang saat itu juga supaya
       kartu tidak pernah tampil sebagai kotak kosong. */
    render(reduce ? 2 : now());
  };
  size();
  new ResizeObserver(size).observe(canvases[0].parentElement!);

  new MutationObserver(() => { theme(); render(0); }).observe(root, { attributes: true, attributeFilter: ['class'] });

  render(2);
  if (reduce) {
    /* statis: satu gambar final saja */
  } else {
    let raf = 0;
    const tick = () => {
      render(now());
      raf = requestAnimationFrame(tick);
    };
    /* raf hidup selama ada satu host terlihat; tiap host diamati sendiri */
    const visible = new Set<HTMLElement>();
    const sync = () => {
      if (!raf && visible.size) raf = requestAnimationFrame(tick);
      else if (!visible.size && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    for (const { host } of painters) {
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting) {
          visible.add(host);
          /* gambar satu bingkai saat kartu masuk layar supaya panel tidak
             pernah kosong walau rAF tertunda (tab latar, muat lambat) */
          render(now());
        } else visible.delete(host);
        sync();
      }).observe(host);
    }
  }
}
