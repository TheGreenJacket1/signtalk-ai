export const CFG = {
  fingerHi: 148,
  fingerLo: 124,
  thumbOpenHi: 0.84,
  thumbOpenLo: 0.64,
  pinchLo: 0.36,
  pinchHi: 0.56,
  dirDeadzone: 0.11,
  voteWindowMs: 520,
  voteAgreement: 0.7,
  holdMs: 360,
  releaseRatio: 0.32,
  calibThreshold: 0.9,
  smooth: { mincutoff: 1.0, beta: 0.32, dcutoff: 1.0 }
};

export const HAND_SHAPES = {
  '00000': { id: 'tahan', motion: { pump: 'semangat' } },
  '11111': { id: 'stop', motion: { wave: 'halo' } },
  '10000': { dirLandmark: 4, dirUp: 'ya', dirDown: 'tidak' },
  '01000': { dirLandmark: 8, dirUp: 'satu', dirDown: 'ini' },
  '01100': { id: 'dua' },
  '11100': { id: 'tiga' },
  '01111': { id: 'empat' },
  '11001': { id: 'cinta' },
  '10001': { id: 'telepon' }
};

export class OneEuroFilter {
  constructor(mincutoff = 1.0, beta = 0, dcutoff = 1.0) {
    this.mincutoff = mincutoff;
    this.beta = beta;
    this.dcutoff = dcutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x, tMs) {
    const t = tMs / 1000;
    if (this.tPrev === null) {
      this.tPrev = t;
      this.xPrev = x;
      this.dxPrev = 0;
      return x;
    }
    let dt = t - this.tPrev;
    if (dt <= 0) dt = 1 / 120;
    this.tPrev = t;
    const dx = (x - this.xPrev) / dt;
    const aD = OneEuroFilter.alpha(this.dcutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const cutoff = this.mincutoff + this.beta * Math.abs(dxHat);
    const a = OneEuroFilter.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }
}

function sub3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function norm3(v) {
  const m = Math.hypot(v.x, v.y, v.z) || 1e-6;
  return { x: v.x / m, y: v.y / m, z: v.z / m };
}

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleAtJoint(world, mcpI, jointI, tipI) {
  const v1 = sub3(world[mcpI], world[jointI]);
  const v2 = sub3(world[tipI], world[jointI]);
  const m1 = Math.hypot(v1.x, v1.y, v1.z);
  const m2 = Math.hypot(v2.x, v2.y, v2.z);
  if (!m1 || !m2) return 180;
  const c = Math.max(-1, Math.min(1, dot3(v1, v2) / (m1 * m2)));
  return (Math.acos(c) * 180) / Math.PI;
}

function buildPalmFrame(world) {
  const origin = world[0];
  const yAxis = norm3(sub3(world[9], origin));
  const rawX = sub3(world[5], world[17]);
  const zAxis = norm3(cross3(rawX, yAxis));
  const xAxis = norm3(cross3(yAxis, zAxis));
  return { origin, xAxis, yAxis, zAxis };
}

export function worldToFeatureVec(world) {
  const scale = dist3(world[0], world[9]) || 1e-6;
  const frame = buildPalmFrame(world);
  const keyIds = [4, 8, 12, 16, 20, 6, 10, 14, 18];
  const vec = [];
  for (const id of keyIds) {
    const p = sub3(world[id], frame.origin);
    vec.push(
      dot3(p, frame.xAxis) / scale,
      dot3(p, frame.yAxis) / scale,
      dot3(p, frame.zAxis) / scale
    );
  }
  return vec;
}

export function cosineSim(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    ma += a[i] * a[i];
    mb += b[i] * b[i];
  }
  if (!ma || !mb) return 0;
  return dot / (Math.sqrt(ma) * Math.sqrt(mb));
}

function hyst(val, prev, hi, lo) {
  return val > hi ? true : val < lo ? false : !!prev;
}

function hystInv(val, prev, enterLo, exitHi) {
  return val < enterLo ? true : val > exitHi ? false : !!prev;
}

function tipDirection(lmImg, tipIdx) {
  const wrist = lmImg[0];
  const tip = lmImg[tipIdx];
  const midMcp = lmImg[9];
  const scale = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y) || 1e-6;
  const diff = (tip.y - wrist.y) / scale;
  if (diff > CFG.dirDeadzone) return 'down';
  if (diff < -CFG.dirDeadzone) return 'up';
  return 'neutral';
}

export function createHybridRuntime() {
  const mk = () => new OneEuroFilter(CFG.smooth.mincutoff, CFG.smooth.beta, CFG.smooth.dcutoff);
  return {
    filters: { idx: mk(), mid: mk(), rng: mk(), pnk: mk(), thumbOpen: mk(), pinch: mk() },
    fstate: { thumb: false, index: false, middle: false, ring: false, pinky: false, pinch: false },
    hist: [],
    voteBuf: [],
    lockedId: null
  };
}

export function classifyFrame(runtime, world, lmImg, now, calib, signMap) {
  const { filters, fstate } = runtime;
  const scale = dist3(world[0], world[9]) || 1e-6;
  const vec = worldToFeatureVec(world);

  const idxA = filters.idx.filter(angleAtJoint(world, 5, 6, 8), now);
  const midA = filters.mid.filter(angleAtJoint(world, 9, 10, 12), now);
  const rngA = filters.rng.filter(angleAtJoint(world, 13, 14, 16), now);
  const pnkA = filters.pnk.filter(angleAtJoint(world, 17, 18, 20), now);
  const thO = filters.thumbOpen.filter(dist3(world[4], world[17]) / scale, now);
  const pn = filters.pinch.filter(dist3(world[4], world[8]) / scale, now);

  fstate.index = hyst(idxA, fstate.index, CFG.fingerHi, CFG.fingerLo);
  fstate.middle = hyst(midA, fstate.middle, CFG.fingerHi, CFG.fingerLo);
  fstate.ring = hyst(rngA, fstate.ring, CFG.fingerHi, CFG.fingerLo);
  fstate.pinky = hyst(pnkA, fstate.pinky, CFG.fingerHi, CFG.fingerLo);
  fstate.thumb = hyst(thO, fstate.thumb, CFG.thumbOpenHi, CFG.thumbOpenLo);
  fstate.pinch = hystInv(pn, fstate.pinch, CFG.pinchLo, CFG.pinchHi);

  const imgScale = Math.hypot(lmImg[9].x - lmImg[0].x, lmImg[9].y - lmImg[0].y) || 0.1;
  runtime.hist.push({ t: now, x: lmImg[0].x / imgScale, y: lmImg[0].y / imgScale });
  while (runtime.hist.length && now - runtime.hist[0].t > 1400) runtime.hist.shift();

  let wave = false;
  let pump = false;
  if (runtime.hist.length > 6) {
    let cx = 0;
    let cy = 0;
    let lx = 0;
    let ly = 0;
    for (let i = 1; i < runtime.hist.length; i++) {
      const dx = runtime.hist[i].x - runtime.hist[i - 1].x;
      const dy = runtime.hist[i].y - runtime.hist[i - 1].y;
      const sx = Math.abs(dx) > 0.045 ? Math.sign(dx) : 0;
      const sy = Math.abs(dy) > 0.055 ? Math.sign(dy) : 0;
      if (sx && lx && sx !== lx) cx++;
      if (sx) lx = sx;
      if (sy && ly && sy !== ly) cy++;
      if (sy) ly = sy;
    }
    wave = cx >= 4;
    pump = cy >= 3;
  }

  const scored = [];
  for (const [id, entry] of Object.entries(calib || {})) {
    if (!signMap[id] || !entry) continue;
    const protos = Array.isArray(entry[0]) ? entry : [entry];
    let bestSim = 0;
    for (const proto of protos) {
      const sim = cosineSim(vec, proto);
      if (sim > bestSim) bestSim = sim;
    }
    if (bestSim >= 0.78) scored.push({ id, score: bestSim, source: 'calib' });
  }

  let ruleId = null;
  if (fstate.pinch) {
    if (fstate.middle && fstate.ring && fstate.pinky) ruleId = 'ok';
    else if (!fstate.middle && !fstate.ring && !fstate.pinky) ruleId = 'uang';
  } else {
    const key =
      (fstate.thumb ? '1' : '0') +
      (fstate.index ? '1' : '0') +
      (fstate.middle ? '1' : '0') +
      (fstate.ring ? '1' : '0') +
      (fstate.pinky ? '1' : '0');
    const shape = HAND_SHAPES[key];
    if (shape) {
      if (shape.motion && wave && shape.motion.wave) ruleId = shape.motion.wave;
      else if (shape.motion && pump && shape.motion.pump) ruleId = shape.motion.pump;
      else if (shape.dirLandmark) {
        const d = tipDirection(lmImg, shape.dirLandmark);
        ruleId = d === 'up' ? shape.dirUp : d === 'down' ? shape.dirDown : null;
      } else {
        ruleId = shape.id || null;
      }
    }
  }

  if (ruleId) {
    const existing = scored.find((item) => item.id === ruleId);
    if (existing) existing.score = Math.min(1, existing.score + 0.08);
    else scored.push({ id: ruleId, score: 0.88, source: 'cam' });
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0] || null;
  const accepted = best && (best.source === 'cam' || best.score >= CFG.calibThreshold) ? best : null;

  return { best: accepted, candidates: scored.slice(0, 3), vec, fstate: { ...fstate } };
}

export function pushVote(runtime, id, now) {
  runtime.voteBuf.push({ id, t: now });
  while (runtime.voteBuf.length && now - runtime.voteBuf[0].t > CFG.voteWindowMs) {
    runtime.voteBuf.shift();
  }
  if (!runtime.voteBuf.length) return { id: null, ratio: 0, ageMs: 0 };
  const counts = new Map();
  for (const v of runtime.voteBuf) counts.set(v.id, (counts.get(v.id) || 0) + 1);
  let bestId = null;
  let bestN = 0;
  for (const [k, n] of counts) {
    if (k !== null && n > bestN) {
      bestN = n;
      bestId = k;
    }
  }
  if (!bestId) return { id: null, ratio: 0, ageMs: now - runtime.voteBuf[0].t };
  return { id: bestId, ratio: bestN / runtime.voteBuf.length, ageMs: now - runtime.voteBuf[0].t };
}
