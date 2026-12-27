function makeData(n, pool) {
  let seed = 42;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const A = Mat.zeros(n), B = Mat.zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      A[i][j] = pool ? pool[i % pool.length][j % pool[0].length] : 40 + Math.floor(rand() * 60);
      B[i][j] = Math.round(rand() * 100) / 100;
    }
  }
  return { A, B };
}

function measure(fn, reps) {
  let total = 0, res;
  for (let i = 0; i < reps; i++) {
    const start = performance.now();
    res = fn();
    total += performance.now() - start;
  }
  return { ms: total / reps, res };
}

function isSame(X, Y) {
  let diff = 0, maxVal = 1;
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < X.length; j++) {
      diff = Math.max(diff, Math.abs(X[i][j] - Y[i][j]));
      maxVal = Math.max(maxVal, Math.abs(X[i][j]));
    }
  }
  return diff / maxVal < 1e-9;
}

function benchmarkOne(n, mode, cutoff, pool) {
  const { A, B } = makeData(n, pool);
  const reps = n <= 64 ? 5 : n <= 128 ? 3 : 1;
  let iterRun = null, straRun = null;

  if (mode !== "strassen") {
    Mat.iterative(A, B); // warm-up
    iterRun = measure(() => Mat.iterative(A, B), reps);
  }
  if (mode !== "iter") {
    Mat.strassenAny(A, B, cutoff); // warm-up
    straRun = measure(() => Mat.strassenAny(A, B, cutoff), reps);
  }

  return {
    n,
    padM: Mat.nextPow2(n),
    iter: iterRun ? iterRun.ms : null,
    stra: straRun ? straRun.ms : null,
    same: iterRun && straRun ? isSame(iterRun.res, straRun.res) : null
  };
}
