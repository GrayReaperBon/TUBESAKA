function rng(seed) {
  // Generator acak berbiji (Mulberry32) agar hasil bisa diulang
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A (n x n): rating pemain x atribut. B (n x n): bobot atribut x peran (0..1)
// pool: baris dari CSV (opsional); jika kosong, rating acak 40-99
function makeData(n, pool) {
  const r = rng(42);
  const A = Mat.zeros(n);
  const B = Mat.zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      A[i][j] = pool
        ? pool[i % pool.length][j % pool[0].length]
        : 40 + Math.floor(r() * 60);
      B[i][j] = Math.round(r() * 100) / 100;
    }
  }
  return { A, B };
}

function timeAvg(fn, reps) {
  let total = 0;
  let res;
  for (let k = 0; k < reps; k++) {
    const s = performance.now();
    res = fn();
    total += performance.now() - s;
  }
  return { ms: total / reps, res };
}

function maxDiff(X, Y) {
  let d = 0;
  let scale = 1;
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < X.length; j++) {
      d = Math.max(d, Math.abs(X[i][j] - Y[i][j]));
      scale = Math.max(scale, Math.abs(X[i][j]));
    }
  }
  return d / scale;
}

// Jalankan satu ukuran n. mode: 'iter' | 'strassen' | 'both'
function benchmarkOne(n, mode, cutoff, pool) {
  const safeCutoff = Math.max(1, cutoff);
  const { A, B } = makeData(n, pool);
  const reps = n <= 64 ? 5 : n <= 128 ? 3 : 1;
  const padM = Mat.nextPow2(n);
  const out = {
    n,
    padM,
    padRatio: padM / n,
    iter: null,
    stra: null,
    relDiff: null,
    same: null
  };

  let iterRun = null;
  let straRun = null;

  if (mode !== "strassen") {
    Mat.iterative(A, B); // satu kali warm-up
    iterRun = timeAvg(() => Mat.iterative(A, B), reps);
    out.iter = iterRun.ms;
  }

  if (mode !== "iter") {
    Mat.strassenAny(A, B, safeCutoff); // satu kali warm-up
    straRun = timeAvg(() => Mat.strassenAny(A, B, safeCutoff), reps);
    out.stra = straRun.ms;
  }

  if (iterRun && straRun) {
    out.relDiff = maxDiff(iterRun.res, straRun.res);
    out.same = out.relDiff < 1e-9;
  }

  return out;
}

// Regresi linear sederhana untuk menghitung kemiringan (slope) dan R² pada grafik log-log
function linearRegression(xs, ys) {
  const k = xs.length;
  if (k < 2) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < k; i++) {
    sx += xs[i];
    sy += ys[i];
    sxy += xs[i] * ys[i];
    sxx += xs[i] * xs[i];
  }
  const denom = k * sxx - sx * sx;
  if (denom === 0) return null;
  const slope = (k * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / k;
  const meanY = sy / k;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < k; i++) {
    const pred = slope * xs[i] + intercept;
    ssTot += (ys[i] - meanY) ** 2;
    ssRes += (ys[i] - pred) ** 2;
  }
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  return { slope, intercept, r2 };
}

// Hitung peringkat kontribusi gabungan pemain berdasarkan jumlah baris C = A x B
function computeFifaRanking(nPreview, pool, playerMeta) {
  const { A, B } = makeData(nPreview, pool);
  const C = Mat.iterative(A, B);
  const ranked = [];

  for (let i = 0; i < nPreview; i++) {
    let sum = 0;
    for (let j = 0; j < nPreview; j++) {
      sum += C[i][j]; // C adalah array 2D (Float64Array per baris)
    }
    const meta = playerMeta && playerMeta.length
      ? playerMeta[i % playerMeta.length]
      : { name: `Pemain Simulasi #${i + 1}`, club: "Rating acak 40–99", position: "-" };

    ranked.push({
      name: meta.name,
      club: meta.club,
      position: meta.position,
      total: sum,
      avg: sum / nPreview
    });
  }

  ranked.sort((a, b) => b.total - a.total);
  return ranked;
}