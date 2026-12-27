const $ = (id) => document.getElementById(id);
let chart = null, pool = null, lastRows = [];

$("csv").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) { pool = null; $("csvInfo").textContent = "Default: rating acak 40–99."; return; }

  const lines = (await file.text()).replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((l) => l.split(","));
  const body = lines.slice(1);
  const isNum = (v) => /^-?\d+(\.\d+)?$/.test((v || "").trim());
  const skipCol = /^(id|sofifa_id|player_id|age|jersey|year|rank)\b|_id$/i;
  const cols = lines[0]
    .map((h, j) => (!skipCol.test(h.trim()) && body.slice(0, 20).every((r) => isNum(r[j])) ? j : -1))
    .filter((j) => j !== -1);

  pool = body.filter((r) => cols.every((j) => isNum(r[j]))).map((r) => cols.map((j) => Number(r[j])));
  $("csvInfo").textContent = pool.length ? `Dimuat: ${pool.length} baris, ${cols.length} atribut.` : "CSV tidak cocok, pakai data acak.";
  if (!pool.length) pool = null;
});

const fmt = (v) => (v == null ? "-" : v < 1 ? v.toFixed(4) : v.toFixed(2));

function renderTable(rows) {
  $("result").querySelector("tbody").innerHTML = rows.map((r) => {
    const both = r.iter != null && r.stra != null;
    const ratio = !both ? "-" : r.stra > 0 ? `${(r.iter / r.stra).toFixed(2)}×` : "-";
    const win = !both ? "-" : Math.abs(r.iter - r.stra) < 1e-6 ? "Seri" : r.iter < r.stra ? "Iteratif" : "Strassen";
    const same = r.same == null ? "-" : r.same ? "Ya" : "Tidak";
    return `<tr><td>${r.n}</td><td>${fmt(r.iter)}</td><td>${fmt(r.stra)}</td><td>${ratio}</td><td>${same}</td><td>${win}</td><td>${r.padM}</td></tr>`;
  }).join("");
}

function renderChart(rows) {
  if (!rows.length || typeof Chart === "undefined") return;
  if (chart) chart.destroy();
  const logY = $("logScale").checked;
  const pts = (key) => rows.map((r) => ({ x: r.n, y: r[key] == null || (logY && r[key] <= 0) ? null : r[key] }));

  chart = new Chart($("chart"), {
    type: "line",
    data: {
      datasets: [
        { label: "Iteratif O(n³)", data: pts("iter"), borderColor: "#1f6b3a", spanGaps: true },
        { label: "Strassen O(n^log₂7)", data: pts("stra"), borderColor: "#d9480f", borderDash: [6, 4], spanGaps: true }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { type: "linear", title: { display: true, text: "Ukuran matriks n" } },
        y: { type: logY ? "logarithmic" : "linear", beginAtZero: !logY, title: { display: true, text: "Waktu (ms)" } }
      }
    }
  });
}

$("logScale").addEventListener("change", () => renderChart(lastRows));

$("run").addEventListener("click", async () => {
  const sizes = [...new Set($("sizes").value.split(",").map((s) => parseInt(s, 10)))]
    .filter((n) => n >= 1 && n <= 512).sort((a, b) => a - b);
  if (!sizes.length) { $("status").textContent = "Isi ukuran n antara 1–512."; return; }

  const mode = document.querySelector("input[name=mode]:checked").value;
  let cutoff = Math.max(1, parseInt($("cutoff").value, 10) || 1);
  if (mode !== "iter" && sizes[sizes.length - 1] >= 256 && cutoff < 16) {
    if (!confirm("n ≥ 256 dengan cutoff kecil bisa membuat browser macet. Ubah cutoff ke 32?")) return;
    cutoff = 32;
    $("cutoff").value = "32";
  }

  $("run").disabled = true;
  lastRows = [];
  for (const n of sizes) {
    $("status").textContent = `Menghitung n = ${n}...`;
    await new Promise((r) => setTimeout(r, 20));
    lastRows.push(benchmarkOne(n, mode, cutoff, pool));
  }

  renderTable(lastRows);
  renderChart(lastRows);
  $("status").textContent = `Selesai: ${lastRows.length} ukuran diuji.`;
  $("run").disabled = false;
});
