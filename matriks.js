// Algoritma perkalian matriks: iteratif O(n^3) dan Strassen rekursif O(n^log2(7))
const Mat = {
  zeros(n) {
    return Array.from({ length: n }, () => new Float64Array(n));
  },

  // Iteratif: tiga loop bersarang (i-j-k) -> selalu Theta(n^3)
  iterative(A, B) {
    const n = A.length;
    const C = Mat.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) {
          s += A[i][k] * B[k][j];
        }
        C[i][j] = s;
      }
    }
    return C;
  },

  add(A, B) {
    const n = A.length;
    const C = Mat.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        C[i][j] = A[i][j] + B[i][j];
      }
    }
    return C;
  },

  sub(A, B) {
    const n = A.length;
    const C = Mat.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        C[i][j] = A[i][j] - B[i][j];
      }
    }
    return C;
  },

  // Bagi matriks menjadi 4 kuadran [11, 12, 21, 22]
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

  // Strassen rekursif: 7 perkalian rekursif; n harus pangkat 2
  strassen(A, B, cutoff = 1) {
    const n = A.length;
    const safeCutoff = Math.max(1, cutoff);
    if (n <= safeCutoff || n === 1) return Mat.iterative(A, B);

    const [a11, a12, a21, a22] = Mat.split(A);
    const [b11, b12, b21, b22] = Mat.split(B);

    const m1 = Mat.strassen(Mat.add(a11, a22), Mat.add(b11, b22), safeCutoff);
    const m2 = Mat.strassen(Mat.add(a21, a22), b11, safeCutoff);
    const m3 = Mat.strassen(a11, Mat.sub(b12, b22), safeCutoff);
    const m4 = Mat.strassen(a22, Mat.sub(b21, b11), safeCutoff);
    const m5 = Mat.strassen(Mat.add(a11, a12), b22, safeCutoff);
    const m6 = Mat.strassen(Mat.sub(a21, a11), Mat.add(b11, b12), safeCutoff);
    const m7 = Mat.strassen(Mat.sub(a12, a22), Mat.add(b21, b22), safeCutoff);

    return Mat.join(
      Mat.add(Mat.sub(Mat.add(m1, m4), m5), m7),
      Mat.add(m3, m5),
      Mat.add(m2, m4),
      Mat.add(Mat.sub(Mat.add(m1, m3), m2), m6)
    );
  },

  // Padding nol ke pangkat 2 terdekat, lalu potong hasilnya kembali ke n x n
  nextPow2(n) {
    let p = 1;
    while (p < n) p *= 2;
    return p;
  },

  pad(M, m) {
    const P = Mat.zeros(m);
    for (let i = 0; i < M.length; i++) {
      for (let j = 0; j < M.length; j++) {
        P[i][j] = M[i][j];
      }
    }
    return P;
  },

  crop(M, n) {
    return M.slice(0, n).map((r) => r.slice(0, n));
  },

  strassenAny(A, B, cutoff = 1) {
    const n = A.length;
    const m = Mat.nextPow2(n);
    const safeCutoff = Math.max(1, cutoff);
    if (m === n) return Mat.strassen(A, B, safeCutoff);
    return Mat.crop(Mat.strassen(Mat.pad(A, m), Mat.pad(B, m), safeCutoff), n);
  },

  // Estimasi total pemanggilan rekursif Strassen (untuk peringatan anti-freeze)
  estimateStrassenCalls(m, cutoff = 1) {
    const safeCutoff = Math.max(1, cutoff);
    let total = 1;
    let level = 1;
    let cur = m;
    while (cur > safeCutoff && cur > 1) {
      level *= 7;
      total += level;
      cur = Math.floor(cur / 2);
    }
    return total;
  }
};