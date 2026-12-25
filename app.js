const $ = (id) => document.getElementById(id);

let chart = null;
let pool = null;
let fifaPlayers = null;
let lastRows = [];

const PREFERRED_STATS = [
  "overall", "potential", "pace", "shooting", "passing", "dribbling",
  "defending", "physic", "crossing", "finishing", "headingaccuracy",
  "shortpassing", "volleys", "curve", "fkaccuracy", "longpassing",
  "ballcontrol", "acceleration", "sprintspeed", "agility", "reactions",
  "balance", "shotpower", "jumping", "stamina", "strength", "longshots",
  "aggression", "interceptions", "positioning", "vision", "penalties",
  "composure", "standingtackle", "slidingtackle"
];

const SKIP_COLS = /^(id|sofifa_id|player_id|unnamed.*|age|jersey.*|kit.*|year|rank|height.*|weight.*)$/i;

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsv(v) {
  const s = String(v == null ? "" : v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function stripHtml(s) {
  return String(s || "").replace(/<[^>]*>/g, "").trim();
}

// Parser CSV RFC-4180: aman untuk tanda koma dalam kutip & BOM UTF-8
function parseCsvRows(text) {
  if (text && text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      row.push(field);
      if (row.length > 1 || row[0].trim() !== "") rows.push(row);
      row = [];
      field = "";
      if (ch === "\r") i++;
    } else if (ch === "\r") {
      row.push(field);
      if (row.length > 1 || row[0].trim() !== "") rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0].trim() !== "") rows.push(row);
  }
  return rows;
}

// Muat CSV dataset FIFA
$("csv").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) {
    pool = null;
    fifaPlayers = null;
    $("csvInfo").textContent = "Tanpa CSV: data rating dibuat acak dalam rentang 40–99.";
    return;
  }

  const parsed = parseCsvRows(await f.text());
  if (parsed.length < 2) {
    pool = null;
    fifaPlayers = null;
    $("csvInfo").textContent = "CSV kosong atau tidak valid. Pakai data acak.";
    return;
  }

  const headers = parsed[0].map((h) => h.trim().toLowerCase());
  const body = parsed.slice(1);
  const isNum = (v) => v !== undefined && /^\s*-?\d+(\.\d+)?\s*$/.test(String(v));

  const findCol = (names) => {
    for (const nm of names) {
      const idx = headers.indexOf(nm);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const iName = findCol(["short_name", "name", "long_name"]);
  const iClub = findCol(["club_name", "club"]);
  const iPos = findCol(["player_positions", "position"]);

  // Prioritaskan kolom statistik FIFA; fallback ke kolom angka non-metadata
  let cols = headers
    .map((h, j) => (PREFERRED_STATS.includes(h) ? j : -1))
    .filter((j) => j !== -1);

  if (cols.length < 2) {
    cols = headers
      .map((h, j) => {
        if (SKIP_COLS.test(h)) return -1;
        const sample = body.slice(0, 50).filter((r) => String(r[j] || "").trim() !== "");
        if (!sample.length) return -1;
        return sample.every((r) => isNum(r[j])) ? j : -1;
      })
      .filter((j) => j !== -1);
  }

  const rows = [];
  const metaList = [];
  for (const r of body) {
    if (cols.some((j) => !isNum(r[j]))) continue;
    const vals = cols.map((j) => Number(r[j]));
    if (!vals.every(Number.isFinite)) continue;
    rows.push(vals);
    metaList.push({
      name: stripHtml(iName >= 0 ? r[iName] : `Pemain #${metaList.length + 1}`),
      club: stripHtml(iClub >= 0 ? r[iClub] : "-"),
      position: stripHtml(iPos >= 0 ? r[iPos] : "-")
    });
  }

  if (!cols.length || !rows.length) {
    pool = null;
    fifaPlayers = null;
    $("csvInfo").textContent = "CSV tidak berisi kolom angka yang bisa dipakai. Pakai data acak.";
    return;
  }

  pool = rows;
  fifaPlayers = metaList;
  $("csvInfo").textContent =
    `Dimuat: ${rows.length.toLocaleString("id-ID")} pemain, ${cols.length} atribut angka (parser kutip aman).`;
});

function parseSizes(text) {
  const list = [...new Set(text.split(",").map((s) => parseInt(s.trim(), 10)))].filter(
    (n) => Number.isFinite(n) && n >= 1 && n <= 512
  );
  return list.sort((a, b) => a - b);
}

function getSelectedMode() {
  const checked = document.querySelector("input[name=mode]:checked");
  return checked ? checked.value : "both";
}

const fmt = (v) => (v == null ? "-" : v < 1 ? v.toFixed(4) : v.toFixed(2));

function formatRatioAndWinner(r) {
  if (r.iter == null || r.stra == null) return { ratio: "-", win: "-" };
  if (r.iter === 0 && r.stra === 0) return { ratio: "—", win: "Seri" };
  if (r.stra === 0) return { ratio: "— (0 ms)", win: "Strassen" };
  if (r.iter === 0) return { ratio: "0.00×", win: "Iteratif" };
  const ratio = `${(r.iter / r.stra).toFixed(2)}×`;
  if (Math.abs(r.iter - r.stra) < 1e-6) return { ratio, win: "Seri" };
  return { ratio, win: r.iter < r.stra ? "Iteratif" : "Strassen" };
}

// --- Peringatan anti-freeze & info padding ---
function getWorstRisk() {
  const mode = getSelectedMode();
  const sizes = parseSizes($("sizes").value);
  if (mode === "iter" || !sizes.length) return null;

  const cutoff = Math.max(1, parseInt($("cutoff").value, 10) || 1);
  const maxN = sizes[sizes.length - 1];
  const maxM = Mat.nextPow2(maxN);
  const callsOnce = Mat.estimateStrassenCalls(maxM, cutoff);
  const reps = maxN <= 64 ? 5 : maxN <= 128 ? 3 : 1;
  const totalCalls = (1 + reps) * callsOnce; // termasuk 1x warm-up di benchmarkOne

  return { maxN, maxM, cutoff, callsOnce, totalCalls };
}

function updateFreezeWarning() {
  const box = $("warnBox");
  const risk = getWorstRisk();
  if (!risk) {
    box.classList.add("hidden");
    return;
  }

  if (risk.callsOnce > 500000) {
    box.textContent =
      `Peringatan berat: n = ${risk.maxN} (padding m = ${risk.maxM}) dengan cutoff = ${risk.cutoff} ` +
      `memicu sekitar ${risk.callsOnce.toLocaleString("id-ID")} panggilan rekursif sekali jalan ` +
      `(≈ ${risk.totalCalls.toLocaleString("id-ID")} total termasuk warm-up). Disarankan ubah cutoff ke 32 atau 64.`;
    box.classList.remove("hidden");
  } else if (risk.maxM > risk.maxN && risk.maxM / risk.maxN > 1.5) {
    box.textContent =
      `Info padding: n = ${risk.maxN} akan dipadding menjadi m = ${risk.maxM} ` +
      `(${(risk.maxM / risk.maxN).toFixed(2)}×). Cocok untuk menguji worst-case padding Strassen.`;
    box.classList.remove("hidden");
  } else {
    box.classList.add("hidden");
  }
}

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("sizes").value = btn.getAttribute("data-preset");
    updateFreezeWarning();
  });
});

$("sizes").addEventListener("input", updateFreezeWarning);
$("cutoff").addEventListener("input", updateFreezeWarning);
document.querySelectorAll("input[name=mode]").forEach((r) => {
  r.addEventListener("change", updateFreezeWarning);
});

// --- Tabel ---
function renderTable(rows) {
  $("result").querySelector("tbody").innerHTML = rows
    .map((r) => {
      const { ratio, win } = formatRatioAndWinner(r);
      const iterCell = r.iter === 0
        ? `<td title="Resolusi timer browser membaca 0 ms">0.0000*</td>`
        : `<td>${fmt(r.iter)}</td>`;
      const straCell = r.stra === 0
        ? `<td title="Resolusi timer browser membaca 0 ms">0.0000*</td>`
        : `<td>${fmt(r.stra)}</td>`;
      const sameTitle = r.relDiff != null ? ` title="Galat relatif: ${r.relDiff.toExponential(2)}"` : "";
      const sameText = r.same == null ? "-" : r.same ? "Ya" : "Tidak";
      const padText = r.padM === r.n ? `${r.padM} (ideal)` : `${r.padM} (${r.padRatio.toFixed(2)}×)`;

      return (
        `<tr><td>${r.n}</td>${iterCell}${straCell}<td>${ratio}</td>` +
        `<td${sameTitle}>${sameText}</td><td>${win}</td><td>${padText}</td></tr>`
      );
    })
    .join("");
}

// --- Grafik (Chart.js utama + fallback HTML5 Canvas bila offline) ---
function drawFallbackChart(rows) {
  const canvas = $("chart");
  const parent = canvas.parentElement;
  const cssW = Math.max(280, parent.clientWidth);
  const cssH = parent.clientHeight || 360;
  const dpr = window.devicePixelRatio || 1;

  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssW, cssH);

  const logY = $("logScale").checked;
  const logX = $("logXScale").checked;
  const isMono = document.body.classList.contains("mono");
  const iterColor = isMono ? "#000000" : "#1f6b3a";
  const straColor = isMono ? "#555555" : "#d9480f";

  const xVals = rows.map((r) => (logX ? Math.log10(r.n) : r.n));
  const yVals = [];
  rows.forEach((r) => {
    if (r.iter != null && (!logY || r.iter > 0)) yVals.push(logY ? Math.log10(r.iter) : r.iter);
    if (r.stra != null && (!logY || r.stra > 0)) yVals.push(logY ? Math.log10(r.stra) : r.stra);
  });

  if (!yVals.length) {
    ctx.fillStyle = "#4a5d52";
    ctx.font = "14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Tidak ada titik > 0 ms untuk ditampilkan pada skala logaritmik.", cssW / 2, cssH / 2);
    return;
  }

  let minX = Math.min(...xVals);
  let maxX = Math.max(...xVals);
  let minY = logY ? Math.min(...yVals) : 0;
  let maxY = Math.max(...yVals);

  if (minX === maxX) {
    minX -= 1;
    maxX += 1;
  }
  if (minY === maxY) {
    if (logY) {
      minY -= 0.5;
      maxY += 0.5;
    } else {
      minY = 0;
      maxY = maxY === 0 ? 1 : maxY * 1.2;
    }
  } else if (logY) {
    const padY = (maxY - minY) * 0.12;
    minY -= padY;
    maxY += padY;
  } else {
    maxY *= 1.1;
  }

  const pad = { left: 68, right: 24, top: 38, bottom: 48 };
  const plotW = cssW - pad.left - pad.right;
  const plotH = cssH - pad.top - pad.bottom;
  const sx = (x) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const sy = (y) => pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;

  // Grid & label sumbu Y
  ctx.strokeStyle = "#e2e8e4";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#333333";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "right";
  const yTicks = 5;
  for (let i = 0; i <= yTicks; i++) {
    const v = minY + (i / yTicks) * (maxY - minY);
    const py = sy(v);
    ctx.beginPath();
    ctx.moveTo(pad.left, py);
    ctx.lineTo(cssW - pad.right, py);
    ctx.stroke();
    const label = logY ? Math.pow(10, v).toFixed(3) : v < 1 ? v.toFixed(3) : v.toFixed(1);
    ctx.fillText(label, pad.left - 8, py + 4);
  }

  // Grid & label sumbu X (hindari teks bertumpuk)
  ctx.textAlign = "center";
  let lastLabelX = -Infinity;
  rows.forEach((r, idx) => {
    const px = sx(logX ? Math.log10(r.n) : r.n);
    ctx.beginPath();
    ctx.moveTo(px, pad.top);
    ctx.lineTo(px, pad.top + plotH);
    ctx.stroke();
    if (px - lastLabelX >= 28 || idx === rows.length - 1) {
      ctx.fillText(String(r.n), px, pad.top + plotH + 17);
      lastLabelX = px;
    }
  });

  // Garis sumbu
  ctx.strokeStyle = "#333333";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(cssW - pad.right, pad.top + plotH);
  ctx.stroke();

  // Judul sumbu
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillStyle = "#111111";
  ctx.fillText(
    logX ? "Ukuran input n (skala logaritmik)" : "Ukuran input n (matriks n × n)",
    pad.left + plotW / 2,
    cssH - 12
  );
  ctx.save();
  ctx.translate(16, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(logY ? "Running time (ms, skala logaritmik)" : "Running time (ms)", 0, 0);
  ctx.restore();

  function drawSeries(key, color, dashed, diamond) {
    const pts = rows
      .filter((r) => r[key] != null && (!logY || r[key] > 0))
      .map((r) => ({
        px: sx(logX ? Math.log10(r.n) : r.n),
        py: sy(logY ? Math.log10(r[key]) : r[key])
      }));
    if (!pts.length) return;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(dashed ? [6, 4] : []);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.px, p.py) : ctx.lineTo(p.px, p.py)));
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = color;
    pts.forEach((p) => {
      ctx.beginPath();
      if (diamond) {
        ctx.moveTo(p.px, p.py - 5);
        ctx.lineTo(p.px + 5, p.py);
        ctx.lineTo(p.px, p.py + 5);
        ctx.lineTo(p.px - 5, p.py);
        ctx.closePath();
      } else {
        ctx.arc(p.px, p.py, 4, 0, Math.PI * 2);
      }
      ctx.fill();
    });
  }

  drawSeries("iter", iterColor, false, false);
  drawSeries("stra", straColor, true, true);

  // Legenda
  ctx.font = "12px system-ui, sans-serif";
  ctx.textAlign = "left";
  let lx = pad.left;
  if (rows.some((r) => r.iter != null)) {
    ctx.strokeStyle = iterColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(lx, 17);
    ctx.lineTo(lx + 22, 17);
    ctx.stroke();
    ctx.fillStyle = "#111111";
    ctx.fillText("Iteratif O(n³)", lx + 28, 21);
    lx += 130;
  }
  if (rows.some((r) => r.stra != null)) {
    ctx.strokeStyle = straColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(lx, 17);
    ctx.lineTo(lx + 22, 17);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#111111";
    ctx.fillText("Strassen O(n^log₂7)", lx + 28, 21);
  }
}

function renderChart(rows) {
  if (!rows.length) return;
  if (typeof Chart === "undefined") {
    drawFallbackChart(rows);
    return;
  }

  if (chart) chart.destroy();
  const logY = $("logScale").checked;
  const logX = $("logXScale").checked;
  const isMono = document.body.classList.contains("mono");
  const iterColor = isMono ? "#000000" : "#1f6b3a";
  const straColor = isMono ? "#555555" : "#d9480f";

  const mapPoints = (key) =>
    rows.map((r) => {
      const val = r[key];
      const invalid = val == null || (logY && val <= 0) || (logX && r.n <= 0);
      return { x: r.n, y: invalid ? null : val, raw: val };
    });

  chart = new Chart($("chart"), {
    type: "line",
    data: {
      datasets: [
        {
          label: "Iteratif O(n³)",
          data: mapPoints("iter"),
          borderColor: iterColor,
          backgroundColor: iterColor,
          borderWidth: 2.5,
          pointRadius: 4,
          pointStyle: "circle",
          spanGaps: true,
          tension: 0.15
        },
        {
          label: "Strassen O(n^log₂7)",
          data: mapPoints("stra"),
          borderColor: straColor,
          backgroundColor: straColor,
          borderWidth: 2.5,
          borderDash: [6, 4],
          pointRadius: 4.5,
          pointStyle: "rectRot",
          spanGaps: true,
          tension: 0.15
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "nearest", intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            title: (items) => {
              if (!items.length) return "";
              const n = items[0].parsed.x;
              return `n = ${n} (padding m = ${Mat.nextPow2(n)})`;
            },
            label: (ctx) => {
              const raw = ctx.raw && ctx.raw.raw;
              if (raw == null) return `${ctx.dataset.label}: tidak diuji`;
              return `${ctx.dataset.label}: ${fmt(raw)} ms`;
            }
          }
        }
      },
      scales: {
        x: {
          type: logX ? "logarithmic" : "linear",
          title: {
            display: true,
            text: logX ? "Ukuran input n (skala logaritmik)" : "Ukuran input n (matriks n × n)"
          }
        },
        y: {
          type: logY ? "logarithmic" : "linear",
          beginAtZero: !logY,
          title: {
            display: true,
            text: logY ? "Running time (ms, skala logaritmik)" : "Running time (ms)"
          }
        }
      }
    }
  });
}

// --- Slope KPI & Analisis Otomatis ---
function renderAnalysis(rows) {
  const grid = $("slopeGrid");
  const box = $("analysisBox");
  if (!rows.length) {
    grid.innerHTML = "";
    box.classList.add("hidden");
    return;
  }

  const getReg = (key) => {
    const valid = rows.filter((r) => r.n > 0 && r[key] != null && r[key] > 0);
    const preferred = valid.filter((r) => r.n >= 16);
    const use = preferred.length >= 2 ? preferred : valid;
    if (use.length < 2) return null;
    const reg = linearRegression(
      use.map((r) => Math.log10(r.n)),
      use.map((r) => Math.log10(r[key]))
    );
    return reg ? { ...reg, count: use.length } : null;
  };

  const iterReg = getReg("iter");
  const strReg = getReg("stra");
  const cards = [];

  if (iterReg) {
    cards.push(
      `<div class="kpi-card">` +
      `<div class="kpi-label">Slope Empiris Iteratif</div>` +
      `<div class="kpi-val">${iterReg.slope.toFixed(3)}</div>` +
      `<div class="kpi-sub">Teori: 3.000 • R² = ${iterReg.r2.toFixed(3)} (${iterReg.count} titik)</div>` +
      `</div>`
    );
  }
  if (strReg) {
    cards.push(
      `<div class="kpi-card">` +
      `<div class="kpi-label">Slope Empiris Strassen</div>` +
      `<div class="kpi-val">${strReg.slope.toFixed(3)}</div>` +
      `<div class="kpi-sub">Teori: 2.807 • R² = ${strReg.r2.toFixed(3)} (${strReg.count} titik)</div>` +
      `</div>`
    );
  }

  const bothRows = rows.filter((r) => r.iter != null && r.stra != null);
  if (bothRows.length) {
    const allSame = bothRows.every((r) => r.same === true);
    cards.push(
      `<div class="kpi-card">` +
      `<div class="kpi-label">Konsistensi Hasil</div>` +
      `<div class="kpi-val">${allSame ? "Valid (Semua Sama)" : "Periksa Selisih"}</div>` +
      `<div class="kpi-sub">Toleransi galat relatif &lt; 10⁻⁹</div>` +
      `</div>`
    );
  }

  grid.innerHTML = cards.join("");

  const bullets = [];
  if (iterReg) {
    bullets.push(
      `Kemiringan log-log Iteratif terukur <strong>${iterReg.slope.toFixed(3)}</strong> (mendekati teori <strong>3.000</strong>).`
    );
  }
  if (strReg) {
    bullets.push(
      `Kemiringan log-log Strassen terukur <strong>${strReg.slope.toFixed(3)}</strong> (teori: log₂(7) ≈ <strong>2.807</strong>).`
    );
  }

  const strWins = bothRows.filter((r) => r.stra < r.iter && r.stra > 0);
  if (strWins.length) {
    bullets.push(`Strassen mulai lebih cepat daripada Iteratif pada ukuran <strong>n = ${strWins[0].n}</strong>.`);
  } else if (bothRows.length) {
    bullets.push(
      "Pada rentang ukuran ini, <strong>Iteratif masih lebih cepat</strong> akibat overhead alokasi array 2D dan salinan sub-matriks pada Strassen."
    );
  }

  const padded = rows.filter((r) => r.padM > r.n);
  if (padded.length) {
    const worst = padded.reduce((a, b) => (b.padRatio > a.padRatio ? b : a));
    bullets.push(
      `Dampak <em>padding</em> terbesar ada pada <strong>n = ${worst.n} → m = ${worst.padM} (${worst.padRatio.toFixed(2)}×)</strong>.`
    );
  }

  const zeroCount = rows.filter((r) => r.iter === 0 || r.stra === 0).length;
  if (zeroCount > 0) {
    bullets.push(
      `Ada ${zeroCount} baris bernilai 0 ms (batas resolusi timer pada n kecil); titik 0 dilewati otomatis pada skala logaritmik.`
    );
  }

  box.innerHTML = `<strong>Ringkasan Analisis Otomatis:</strong><ul>${bullets.map((b) => `<li>${b}</li>`).join("")}</ul>`;
  box.classList.remove("hidden");
}

// --- Pratinjau Top-10 Kontribusi Pemain ---
function renderFifaPreview(rows) {
  if (!rows.length) return;
  const maxN = rows[rows.length - 1].n;
  const nPreview = Math.min(Math.max(maxN, 1), 64);
  const ranked = computeFifaRanking(nPreview, pool, fifaPlayers);

  $("fifaTable").querySelector("tbody").innerHTML = ranked
    .slice(0, 10)
    .map(
      (item, idx) =>
        `<tr><td>#${idx + 1}</td>` +
        `<td>${escapeHtml(item.name)}</td>` +
        `<td>${escapeHtml(item.club)} • ${escapeHtml(item.position)}</td>` +
        `<td>${item.total.toFixed(2)}</td>` +
        `<td>${item.avg.toFixed(2)}</td></tr>`
    )
    .join("");

  const srcText = fifaPlayers ? "CSV dataset FIFA" : "data simulasi acak 40–99";
  $("fifaNote").textContent =
    `Menampilkan Top-${Math.min(10, nPreview)} dari matriks contoh berukuran ${nPreview}×${nPreview} ` +
    `(${srcText}). Matriks B memakai bobot peran acak berbiji 0–1 dari benchmark.js.`;
}

function render(rows) {
  lastRows = rows;
  renderTable(rows);
  renderChart(rows);
  renderAnalysis(rows);
  renderFifaPreview(rows);
  $("exportCsv").disabled = !rows.length;
  $("exportPng").disabled = !rows.length;
}

// --- Live toggle grafik & resize ---
$("logScale").addEventListener("change", () => {
  if (lastRows.length) renderChart(lastRows);
});
$("logXScale").addEventListener("change", () => {
  if (lastRows.length) renderChart(lastRows);
});
$("monoToggle").addEventListener("change", () => {
  document.body.classList.toggle("mono", $("monoToggle").checked);
  if (lastRows.length) renderChart(lastRows);
});
window.addEventListener("resize", () => {
  if (typeof Chart === "undefined" && lastRows.length) {
    drawFallbackChart(lastRows);
  }
});

// --- Ekspor CSV & PNG ---
$("exportCsv").addEventListener("click", () => {
  if (!lastRows.length) return;
  const header = [
    "n", "padding_m", "rasio_padding", "iteratif_ms",
    "strassen_ms", "rasio_iter_str", "galat_relatif", "hasil_sama"
  ];
  const lines = [header.join(",")];
  lastRows.forEach((r) => {
    const ratio =
      r.iter != null && r.stra != null && r.stra > 0 ? (r.iter / r.stra).toFixed(4) : "";
    lines.push(
      [
        r.n,
        r.padM,
        r.padRatio.toFixed(4),
        r.iter != null ? r.iter.toFixed(5) : "",
        r.stra != null ? r.stra.toFixed(5) : "",
        ratio,
        r.relDiff != null ? r.relDiff.toExponential(4) : "",
        r.same == null ? "" : r.same ? "Ya" : "Tidak"
      ]
        .map(escapeCsv)
        .join(",")
    );
  });

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "benchmark_aka_iteratif_vs_strassen.csv";
  a.click();
  URL.revokeObjectURL(a.href);
});

$("exportPng").addEventListener("click", () => {
  if (!lastRows.length) return;
  const src = $("chart");
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0);

  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "grafik_aka_iteratif_vs_strassen.png";
  a.click();
});

// --- Jalankan benchmark ---
$("run").addEventListener("click", async () => {
  const sizes = parseSizes($("sizes").value);
  if (!sizes.length) {
    $("status").textContent = "Masukkan minimal satu ukuran n antara 1 dan 512, misalnya 8,16,32,64.";
    return;
  }

  const mode = getSelectedMode();
  let cutoff = Math.max(1, parseInt($("cutoff").value, 10) || 1);

  const risk = getWorstRisk();
  if (risk && risk.callsOnce > 500000) {
    const ok = window.confirm(
      `Kombinasi n = ${risk.maxN} (padding m = ${risk.maxM}) dan cutoff = ${risk.cutoff} ` +
      `memicu ±${risk.totalCalls.toLocaleString("id-ID")} panggilan rekursif (termasuk warm-up) dan bisa membekukan browser.\n\n` +
      `Tekan OK untuk menaikkan cutoff ke 32 otomatis dan lanjutkan, atau Cancel untuk membatalkan.`
    );
    if (!ok) {
      $("status").textContent = "Dibatalkan agar browser tidak macet. Naikkan cutoff ke ≥ 32.";
      return;
    }
    cutoff = 32;
    $("cutoff").value = "32";
    updateFreezeWarning();
  }

  $("run").disabled = true;
  const rows = [];
  for (const n of sizes) {
    $("status").textContent = `Menghitung n = ${n} ...`;
    await new Promise((r) => setTimeout(r, 30)); // beri waktu browser memperbarui tampilan status
    rows.push(benchmarkOne(n, mode, cutoff, pool));
  }
  render(rows);
  $("status").textContent = `Selesai: ${rows.length} ukuran input diuji.`;
  $("run").disabled = false;
});

updateFreezeWarning();