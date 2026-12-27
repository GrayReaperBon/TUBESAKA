const Mat = {
  zeros: (n) => Array.from({ length: n }, () => new Float64Array(n)),

  iterative(A, B) {
    const n = A.length;
    const C = Mat.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < n; k++) C[i][j] += A[i][k] * B[k][j];
      }
    }
    return C;
  },

  addSub(A, B, sign = 1) {
    const n = A.length;
    const C = Mat.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) C[i][j] = A[i][j] + sign * B[i][j];
    }
    return C;
  },

  split(M) {
    const h = M.length / 2;
    const q = [Mat.zeros(h), Mat.zeros(h), Mat.zeros(h), Mat.zeros(h)];
    for (let i = 0; i < h; i++) {
      for (let j = 0; j < h; j++) {
        q[0][i][j] = M[i][j];
        q[1][i][j] = M[i][j + h];
        q[2][i][j] = M[i + h][j];
        q[3][i][j] = M[i + h][j + h];
      }
    }
    return q;
  },

  join(c11, c12, c21, c22) {
    const h = c11.length;
    const C = Mat.zeros(2 * h);
    for (let i = 0; i < h; i++) {
      for (let j = 0; j < h; j++) {
        C[i][j] = c11[i][j];
        C[i][j + h] = c12[i][j];
        C[i + h][j] = c21[i][j];
        C[i + h][j + h] = c22[i][j];
      }
    }
    return C;
  },

  strassen(A, B, cutoff = 32) {
    const n = A.length;
    if (n <= cutoff || n === 1) return Mat.iterative(A, B);

    const [a11, a12, a21, a22] = Mat.split(A);
    const [b11, b12, b21, b22] = Mat.split(B);
    const m1 = Mat.strassen(Mat.addSub(a11, a22), Mat.addSub(b11, b22), cutoff);
    const m2 = Mat.strassen(Mat.addSub(a21, a22), b11, cutoff);
    const m3 = Mat.strassen(a11, Mat.addSub(b12, b22, -1), cutoff);
    const m4 = Mat.strassen(a22, Mat.addSub(b21, b11, -1), cutoff);
    const m5 = Mat.strassen(Mat.addSub(a11, a12), b22, cutoff);
    const m6 = Mat.strassen(Mat.addSub(a21, a11, -1), Mat.addSub(b11, b12), cutoff);
    const m7 = Mat.strassen(Mat.addSub(a12, a22, -1), Mat.addSub(b21, b22), cutoff);

    return Mat.join(
      Mat.addSub(Mat.addSub(Mat.addSub(m1, m4), m5, -1), m7),
      Mat.addSub(m3, m5),
      Mat.addSub(m2, m4),
      Mat.addSub(Mat.addSub(Mat.addSub(m1, m3), m2, -1), m6)
    );
  },

  nextPow2(n) {
    let p = 1;
    while (p < n) p *= 2;
    return p;
  },

  strassenAny(A, B, cutoff = 32) {
    const n = A.length;
    const m = Mat.nextPow2(n);
    if (m === n) return Mat.strassen(A, B, cutoff);
    const Ap = Mat.zeros(m), Bp = Mat.zeros(m);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        Ap[i][j] = A[i][j];
        Bp[i][j] = B[i][j];
      }
    }
    return Mat.strassen(Ap, Bp, cutoff).slice(0, n).map((r) => r.slice(0, n));
  }
};
