import { JobSearchEntry, StudySessionEntry } from '../types/study';
import { getTodayISO } from './analytics';

function escapeCSV(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportEntriesToCSV(
  studySessions: StudySessionEntry[],
  jobLogs: JobSearchEntry[]
): void {
  const headers = [
    'Fecha',
    'Tipo de Registro',
    'Sesión #',
    'Área de Estudio',
    'Curso Específico',
    'Capítulos y Temas Cubiertos',
    'Horas Efectivas de Estudio',
    'Ejercicios por Cuenta Propia',
    'Ejercicios con Ayuda (Libro/IA)',
    'Autonomía (%)',
    'Horas Búsqueda de Empleo',
    'Aplicaciones Enviadas',
    'Notas u Obstáculos',
  ];

  const studyRows = studySessions.map((e) => {
    const totalEx = (e.soloExercises || 0) + (e.guidedExercises || 0);
    const autonomyPct = totalEx > 0 ? `${Math.round((e.soloExercises / totalEx) * 100)}%` : 'N/A';

    return {
      sortKey: `${e.date}-0-${String(e.sessionNumber).padStart(2, '0')}`,
      cols: [
        e.date,
        'Estudio',
        e.sessionNumber,
        e.area,
        e.course,
        e.topics,
        e.studyHours,
        e.soloExercises,
        e.guidedExercises,
        autonomyPct,
        '',
        '',
        e.notes,
      ],
    };
  });

  const jobRows = jobLogs.map((j) => ({
    sortKey: `${j.date}-1-00`,
    cols: [
      j.date,
      'Empleo Remoto',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      j.jobSearchHours,
      j.jobApplications,
      j.notes,
    ],
  }));

  const combined = [...studyRows, ...jobRows]
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map((r) => r.cols.map(escapeCSV).join(','));

  const csvContent = '\uFEFF' + [headers.map(escapeCSV).join(','), ...combined].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `bitacora-privado-im-${getTodayISO()}.csv`);
}

/**
 * Generates and downloads a 100% self-contained single-file HTML version of the app
 * with separated Study Session (1, 2, 3...) and Remote Job Search forms, no break tracking,
 * Chart.js via CDN, CSV export, and browser LocalStorage.
 */
export function exportStandaloneHTML(
  studySessions: StudySessionEntry[],
  jobLogs: JobSearchEntry[]
): void {
  const safeStudyJSON = JSON.stringify(studySessions).replace(/<\/script/gi, '<\\/script');
  const safeJobJSON = JSON.stringify(jobLogs).replace(/<\/script/gi, '<\\/script');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bitácora Privado IM — Seguimiento de Estudio y Empleo (Offline)</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"><\/script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #0B1120;
      --surface: #111827;
      --surface-2: #172133;
      --border: #243247;
      --text: #F1F5F9;
      --muted: #94A3B8;
      --accent: #38BDF8;
      --amber: #F59E0B;
      --green: #16A34A;
      --red: #DC2626;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Public Sans', system-ui, -apple-system, sans-serif;
      line-height: 1.5;
      min-height: 100vh;
    }
    h1, h2, h3, h4 { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
    .mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    .container { max-width: 1280px; margin: 0 auto; padding: 24px; }
    header {
      display: flex; align-items: center; justify-content: space-between; gap: 24px;
      padding: 16px 24px; border-bottom: 1px solid var(--border); background: #0D1526;
      position: sticky; top: 0; z-index: 20;
    }
    .brand { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 700; font-size: 18px; white-space: nowrap; }
    nav { display: flex; gap: 20px; flex-wrap: wrap; }
    nav button {
      background: none; border: none; color: var(--muted); font-size: 14px; font-weight: 500;
      cursor: pointer; padding: 6px 2px; border-bottom: 2px solid transparent; white-space: nowrap;
    }
    nav button.active { color: var(--text); border-bottom-color: var(--accent); }
    .btn {
      background: var(--accent); color: #082F49; border: none; border-radius: 8px;
      padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .btn-amber { background: var(--amber); color: #1C1917; }
    .btn-secondary { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
    .btn-danger { background: rgba(220,38,38,0.16); color: #FCA5A5; border: 1px solid rgba(220,38,38,0.4); }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 24px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-bottom: 24px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
    .label { font-size: 12px; color: var(--muted); margin-bottom: 6px; display: block; }
    .kpi { font-size: 28px; font-weight: 700; margin-bottom: 4px; }
    .sub { font-size: 12px; color: var(--muted); }
    .status-ok { color: #4ADE80; }
    .status-warn { color: #FBBF24; }
    .status-bad { color: #F87171; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .full { grid-column: 1 / -1; }
    input, select, textarea {
      width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text);
      border-radius: 8px; padding: 10px 12px; font-size: 14px; font-family: inherit;
    }
    input:focus, select:focus, textarea:focus { outline: 2px solid var(--accent); border-color: transparent; }
    .bar-track { width: 100%; height: 8px; background: var(--bg); border-radius: 99px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; border-radius: 99px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 500; font-size: 12px; }
    .num { text-align: right; }
    .hidden { display: none !important; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
    @media (max-width: 960px) {
      .grid-4, .grid-2, .form-grid { grid-template-columns: 1fr; }
      header { flex-wrap: wrap; }
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">Bitácora Privado IM</div>
    <nav>
      <button id="tab-dashboard" class="active" onclick="switchTab('dashboard')">Dashboard</button>
      <button id="tab-study" onclick="switchTab('study')">Registro de Estudio</button>
      <button id="tab-job" onclick="switchTab('job')">Búsqueda de Empleo</button>
      <button id="tab-history" onclick="switchTab('history')">Historial</button>
    </nav>
    <button class="btn" onclick="exportCSV()">Exportar CSV</button>
  </header>

  <main class="container">
    <section id="view-dashboard">
      <div class="toolbar">
        <div>
          <h1 style="font-size:24px;">Panel de Progreso — Examen Privado</h1>
          <p class="sub">Meta semanal: 24 h estudio efectivo · 10 h búsqueda de empleo remoto</p>
        </div>
        <div style="display:flex;gap:10px;">
          <button class="btn" onclick="switchTab('study')">Registrar sesión de estudio</button>
          <button class="btn btn-amber" onclick="switchTab('job')">Registrar empleo</button>
        </div>
      </div>
      <div class="grid-4" id="kpi-strip"></div>
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:16px;margin-bottom:4px;">Horas estudiadas y empleo (últimos 14 días)</h3>
          <p class="sub" style="margin-bottom:14px;">Comparativa diaria en horas efectivas</p>
          <div style="height:260px;"><canvas id="dailyChart"></canvas></div>
        </div>
        <div class="card">
          <h3 style="font-size:16px;margin-bottom:4px;">Balance por área</h3>
          <p class="sub" style="margin-bottom:14px;">Detecta si estás descuidando alguno de los 3 libros</p>
          <div id="area-balance"></div>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:16px;margin-bottom:4px;">Detector de Fortalezas y Debilidades</h3>
          <p class="sub" style="margin-bottom:14px;">Proporción de ejercicios resueltos por cuenta propia vs. con ayuda</p>
          <div id="diagnostics-list"></div>
        </div>
        <div class="card">
          <h3 style="font-size:16px;margin-bottom:4px;">Notas y obstáculos recientes</h3>
          <p class="sub" style="margin-bottom:14px;">Patrones de estudio y seguimiento de empleo remoto</p>
          <div id="notes-list"></div>
        </div>
      </div>
    </section>

    <section id="view-study" class="hidden">
      <div class="toolbar">
        <div>
          <h1 style="font-size:24px;">Registro de Sesión de Estudio</h1>
          <p class="sub">Registra cada área estudiada en el día como sesión #1, #2 o #3</p>
        </div>
      </div>
      <form id="study-form" class="card form-grid">
        <div>
          <label class="label" for="s-date">Fecha</label>
          <input id="s-date" type="date" required />
        </div>
        <div>
          <label class="label" for="s-num">Número de sesión del día (1, 2, 3...)</label>
          <input id="s-num" type="number" min="1" max="10" step="1" value="1" required />
        </div>
        <div>
          <label class="label" for="s-area">Área de estudio</label>
          <select id="s-area" required>
            <option value="Diseño Mecánico">Diseño Mecánico</option>
            <option value="Conservación de Energía">Conservación de Energía</option>
            <option value="Procesos de Fabricación">Procesos de Fabricación</option>
          </select>
        </div>
        <div>
          <label class="label" for="s-course">Curso específico (selecciona o escribe)</label>
          <input id="s-course" list="course-options" placeholder="Ej. Shigley — Diseño en Ingeniería Mecánica" required />
          <datalist id="course-options"></datalist>
        </div>
        <div class="full">
          <label class="label" for="s-topics">Capítulos y temas cubiertos</label>
          <input id="s-topics" type="text" placeholder="Ej. Cap. 5: Teorías de falla estática y círculo de Mohr" required />
        </div>
        <div>
          <label class="label" for="s-hours">Horas efectivas de estudio</label>
          <input id="s-hours" type="number" step="0.25" min="0" max="24" value="2.5" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label class="label" for="s-solo">Ejercicios propios</label>
            <input id="s-solo" type="number" step="1" min="0" value="0" required />
          </div>
          <div>
            <label class="label" for="s-guided">Ejercicios con ayuda</label>
            <input id="s-guided" type="number" step="1" min="0" value="0" required />
          </div>
        </div>
        <div class="full">
          <label class="label" for="s-notes">Notas u obstáculos</label>
          <textarea id="s-notes" rows="3" placeholder="Ej. Me trabé en el área neta de esfuerzo"></textarea>
        </div>
        <div class="full" style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn">Guardar sesión de estudio</button>
        </div>
      </form>
    </section>

    <section id="view-job" class="hidden">
      <div class="toolbar">
        <div>
          <h1 style="font-size:24px;">Registro de Búsqueda de Empleo Remoto</h1>
          <p class="sub">Guarda tus horas de búsqueda y postulaciones de forma independiente</p>
        </div>
      </div>
      <form id="job-form" class="card form-grid">
        <div>
          <label class="label" for="j-date">Fecha</label>
          <input id="j-date" type="date" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label class="label" for="j-hours">Horas dedicadas</label>
            <input id="j-hours" type="number" step="0.25" min="0" max="24" value="1.5" required />
          </div>
          <div>
            <label class="label" for="j-apps">Aplicaciones enviadas</label>
            <input id="j-apps" type="number" step="1" min="0" value="0" required />
          </div>
        </div>
        <div class="full">
          <label class="label" for="j-notes">Notas, vacantes o seguimiento</label>
          <textarea id="j-notes" rows="3" placeholder="Ej. Vacantes aplicadas, mejoras de CV o portafolio"></textarea>
        </div>
        <div class="full" style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-amber">Guardar registro de empleo</button>
        </div>
      </form>
    </section>

    <section id="view-history" class="hidden">
      <div class="toolbar">
        <div>
          <h1 style="font-size:24px;">Historial de Registros</h1>
          <p class="sub">Sesiones de estudio y búsqueda de empleo guardados localmente</p>
        </div>
        <button class="btn btn-secondary" onclick="exportCSV()">Descargar CSV</button>
      </div>
      <div class="card" style="overflow-x:auto;margin-bottom:20px;">
        <h3 style="font-size:15px;margin-bottom:12px;">Sesiones de Estudio</h3>
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Sesión</th>
              <th>Área / Curso</th>
              <th>Temas</th>
              <th class="num">Horas</th>
              <th class="num">Propios / Ayuda</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="study-history-body"></tbody>
        </table>
      </div>
      <div class="card" style="overflow-x:auto;">
        <h3 style="font-size:15px;margin-bottom:12px;">Búsqueda de Empleo Remoto</h3>
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th class="num">Horas</th>
              <th class="num">Aplicaciones</th>
              <th>Notas</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="job-history-body"></tbody>
        </table>
      </div>
    </section>
  </main>

  <script>
    const STUDY_KEY = 'privado_im_study_sessions_v2';
    const JOB_KEY = 'privado_im_job_logs_v2';
    const COURSES = {
      'Diseño Mecánico': [
        'Shigley — Diseño en Ingeniería Mecánica',
        'Mecánica de Materiales (Hibbeler / Beer)',
        'Elementos de Máquinas y Transmisiones',
        'Análisis de Esfuerzos y Teorías de Falla',
        'Estática y Dinámica de Mecanismos',
        'Vibraciones Mecánicas'
      ],
      'Conservación de Energía': [
        'Termodinámica (Çengel & Boles)',
        'Mecánica de Fluidos (White / Mott)',
        'Transferencia de Calor (Incropera / Çengel)',
        'Ciclos de Potencia y Refrigeración',
        'Turbomáquinas y Sistemas Hidráulicos'
      ],
      'Procesos de Fabricación': [
        'Manufactura Moderna (Groover)',
        'Ciencia e Ingeniería de Materiales (Callister)',
        'Procesos de Maquinado y CNC',
        'Fundición, Conformado y Soldadura',
        'Metrología, Tolerancias y Control de Calidad'
      ]
    };

    const SEED_STUDY = ${safeStudyJSON};
    const SEED_JOB = ${safeJobJSON};

    function todayISO() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function isoToDay(iso) {
      const [y, m, d] = iso.split('-').map(Number);
      return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    }
    function dayToISO(num) {
      const d = new Date(num * 86400000);
      return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
    }

    function loadList(key, seed) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) return JSON.parse(raw);
        if (seed.length) { localStorage.setItem(key, JSON.stringify(seed)); return seed; }
        return [];
      } catch { return []; }
    }

    let studySessions = loadList(STUDY_KEY, SEED_STUDY);
    let jobLogs = loadList(JOB_KEY, SEED_JOB);
    let chartInstance = null;

    function nextSessionFor(dateISO) {
      const nums = studySessions.filter(s => s.date === dateISO).map(s => Number(s.sessionNumber) || 1);
      return nums.length ? Math.max(...nums) + 1 : 1;
    }

    function updateCourseList() {
      const area = document.getElementById('s-area').value;
      const dl = document.getElementById('course-options');
      const unique = new Set(COURSES[area] || []);
      studySessions.filter(s => s.area === area).forEach(s => unique.add(s.course));
      dl.innerHTML = Array.from(unique).map(c => '<option value="' + c.replace(/"/g, '&quot;') + '"></option>').join('');
    }

    function switchTab(tab) {
      ['dashboard', 'study', 'job', 'history'].forEach(t => {
        document.getElementById('view-' + t).classList.toggle('hidden', t !== tab);
        document.getElementById('tab-' + t).classList.toggle('active', t === tab);
      });
      if (tab === 'study') {
        const dt = document.getElementById('s-date').value || todayISO();
        document.getElementById('s-num').value = nextSessionFor(dt);
      }
      if (tab === 'dashboard') renderDashboard();
      if (tab === 'history') renderHistory();
    }

    function calcStreak() {
      const map = new Map();
      studySessions.forEach(s => map.set(s.date, (map.get(s.date) || 0) + (Number(s.studyHours) || 0)));
      const days = Array.from(map.entries()).filter(([, h]) => h > 0).map(([d]) => isoToDay(d)).sort((a, b) => a - b);
      if (!days.length) return { current: 0, best: 0 };
      const set = new Set(days);
      let best = 1, run = 1;
      for (let i = 1; i < days.length; i++) {
        run = (days[i] - days[i - 1] === 1) ? run + 1 : 1;
        if (run > best) best = run;
      }
      const t = isoToDay(todayISO());
      let cur = 0, c = set.has(t) ? t : t - 1;
      while (set.has(c)) { cur++; c--; }
      return { current: cur, best };
    }

    function renderDashboard() {
      const today = todayISO();
      const [y, m, d] = today.split('-').map(Number);
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const daysSinceMon = dow === 0 ? 6 : dow - 1;
      const startNum = isoToDay(today) - daysSinceMon;
      const endNum = startNum + 6;
      const dayIdx = daysSinceMon + 1;

      let wkStudy = 0, wkJob = 0, wkApps = 0, totalStudy = 0;
      studySessions.forEach(s => {
        totalStudy += Number(s.studyHours) || 0;
        const n = isoToDay(s.date);
        if (n >= startNum && n <= endNum) wkStudy += Number(s.studyHours) || 0;
      });
      jobLogs.forEach(j => {
        const n = isoToDay(j.date);
        if (n >= startNum && n <= endNum) {
          wkJob += Number(j.jobSearchHours) || 0;
          wkApps += Number(j.jobApplications) || 0;
        }
      });

      const expStudy = (24 / 7) * dayIdx;
      const expJob = (10 / 7) * dayIdx;
      const ratio = (wkStudy + wkJob) / (expStudy + expJob);
      let status = 'Sin registros', statusClass = '';
      if (studySessions.length || jobLogs.length) {
        if ((wkStudy >= 24 && wkJob >= 10) || (ratio >= 1.08 && wkStudy >= expStudy)) {
          status = 'Adelantado'; statusClass = 'status-ok';
        } else if (ratio >= 0.85 && wkStudy >= expStudy * 0.8) {
          status = 'A tiempo'; statusClass = 'status-warn';
        } else {
          status = 'Atrasado'; statusClass = 'status-bad';
        }
      }

      const streak = calcStreak();
      document.getElementById('kpi-strip').innerHTML =
        '<div class="card"><span class="label">Racha de estudio</span><div class="kpi mono">' + streak.current + ' días</div><div class="sub">Mejor racha: ' + streak.best + ' días</div></div>' +
        '<div class="card"><span class="label">Estado del plan semanal</span><div class="kpi ' + statusClass + '">' + status + '</div><div class="sub mono">' + wkStudy.toFixed(1) + '/24 h estudio · ' + wkJob.toFixed(1) + '/10 h empleo</div></div>' +
        '<div class="card"><span class="label">Horas acumuladas totales</span><div class="kpi mono">' + totalStudy.toFixed(1) + ' h</div><div class="sub">' + studySessions.length + ' sesiones registradas</div></div>' +
        '<div class="card"><span class="label">Aplicaciones esta semana</span><div class="kpi mono">' + wkApps + '</div><div class="sub mono">' + wkJob.toFixed(1) + ' h búsqueda remota</div></div>';

      const areas = ['Diseño Mecánico', 'Conservación de Energía', 'Procesos de Fabricación'];
      const colors = ['#38BDF8', '#F59E0B', '#10B981'];
      document.getElementById('area-balance').innerHTML = areas.map((area, i) => {
        const subset = studySessions.filter(s => s.area === area);
        const hrs = subset.reduce((a, b) => a + (Number(b.studyHours) || 0), 0);
        const pct = totalStudy > 0 ? Math.round((hrs / totalStudy) * 100) : 0;
        const warn = totalStudy >= 4 && pct < 20 ? ' · Área descuidada' : '';
        return '<div style="margin-bottom:14px;"><div style="display:flex;justify-content:space-between;font-size:13px;"><span>' + area + '<span class="status-warn">' + warn + '</span></span><span class="mono">' + hrs.toFixed(1) + ' h (' + pct + '%)</span></div><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + colors[i] + '"></div></div></div>';
      }).join('');

      document.getElementById('diagnostics-list').innerHTML = areas.map(area => {
        const subset = studySessions.filter(s => s.area === area);
        const solo = subset.reduce((a, b) => a + (Number(b.soloExercises) || 0), 0);
        const guided = subset.reduce((a, b) => a + (Number(b.guidedExercises) || 0), 0);
        const tot = solo + guided;
        if (!tot) return '<div style="padding:10px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--muted);">' + area + ' — Sin ejercicios registrados</div>';
        const pct = Math.round((solo / tot) * 100);
        const cls = pct >= 65 ? 'status-ok' : pct >= 50 ? 'status-warn' : 'status-bad';
        const tag = pct >= 65 ? 'Fortaleza' : pct >= 50 ? 'En consolidación' : 'Cuello de botella (repasar teoría)';
        return '<div style="padding:10px 0;border-bottom:1px solid var(--border);"><div style="display:flex;justify-content:space-between;font-size:13px;"><strong>' + area + '</strong><span class="' + cls + '">' + tag + '</span></div><div class="sub mono">' + solo + ' por cuenta propia · ' + guided + ' con ayuda (' + pct + '% autonomía)</div></div>';
      }).join('');

      const notesCombined = [
        ...studySessions.filter(s => s.notes && s.notes.trim()).map(s => ({ date: s.date, tag: s.area + ' · Sesión #' + s.sessionNumber, text: s.notes })),
        ...jobLogs.filter(j => j.notes && j.notes.trim()).map(j => ({ date: j.date, tag: 'Empleo remoto', text: j.notes }))
      ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

      document.getElementById('notes-list').innerHTML = notesCombined.length
        ? notesCombined.map(n => '<div style="padding:10px 0;border-bottom:1px solid var(--border);font-size:13px;"><div class="sub mono">' + n.date + ' · ' + n.tag + '</div><div>' + n.text.replace(/</g, '&lt;') + '</div></div>').join('')
        : '<p class="sub">Tus notas y obstáculos recientes aparecerán aquí.</p>';

      const labels = [], studyData = [], jobData = [];
      const todayNum = isoToDay(today);
      for (let i = 13; i >= 0; i--) {
        const iso = dayToISO(todayNum - i);
        labels.push(iso.slice(5));
        studyData.push(studySessions.filter(s => s.date === iso).reduce((a, b) => a + (Number(b.studyHours) || 0), 0));
        jobData.push(jobLogs.filter(j => j.date === iso).reduce((a, b) => a + (Number(b.jobSearchHours) || 0), 0));
      }

      const ctx = document.getElementById('dailyChart').getContext('2d');
      if (chartInstance) chartInstance.destroy();
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'Estudio (h)', data: studyData, backgroundColor: '#38BDF8', borderRadius: 4 },
            { label: 'Empleo (h)', data: jobData, backgroundColor: '#F59E0B', borderRadius: 4 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#CBD5E1' } } },
          scales: {
            x: { ticks: { color: '#94A3B8' }, grid: { color: '#1E293B' } },
            y: { beginAtZero: true, ticks: { color: '#94A3B8' }, grid: { color: '#1E293B' } }
          }
        }
      });
    }

    function renderHistory() {
      const sortedStudy = [...studySessions].sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber);
      document.getElementById('study-history-body').innerHTML = sortedStudy.length
        ? sortedStudy.map(s => '<tr><td class="mono">' + s.date + '</td><td class="mono">Sesión #' + s.sessionNumber + '</td><td><strong>' + s.area + '</strong><div class="sub">' + (s.course || '') + '</div></td><td>' + (s.topics || '') + '</td><td class="num mono">' + Number(s.studyHours).toFixed(1) + ' h</td><td class="num mono">' + s.soloExercises + ' / ' + s.guidedExercises + '</td><td><button class="btn btn-danger" style="padding:4px 8px;font-size:12px;" onclick="deleteStudy(\\'' + s.id + '\\')">Eliminar</button></td></tr>').join('')
        : '<tr><td colspan="7" class="sub" style="text-align:center;padding:20px;">Aún no hay sesiones de estudio.</td></tr>';

      const sortedJobs = [...jobLogs].sort((a, b) => b.date.localeCompare(a.date));
      document.getElementById('job-history-body').innerHTML = sortedJobs.length
        ? sortedJobs.map(j => '<tr><td class="mono">' + j.date + '</td><td class="num mono">' + Number(j.jobSearchHours).toFixed(1) + ' h</td><td class="num mono">' + j.jobApplications + '</td><td>' + (j.notes || '—') + '</td><td><button class="btn btn-danger" style="padding:4px 8px;font-size:12px;" onclick="deleteJob(\\'' + j.id + '\\')">Eliminar</button></td></tr>').join('')
        : '<tr><td colspan="5" class="sub" style="text-align:center;padding:20px;">Aún no hay registros de búsqueda de empleo.</td></tr>';
    }

    function deleteStudy(id) {
      studySessions = studySessions.filter(s => s.id !== id);
      localStorage.setItem(STUDY_KEY, JSON.stringify(studySessions));
      renderHistory();
    }
    function deleteJob(id) {
      jobLogs = jobLogs.filter(j => j.id !== id);
      localStorage.setItem(JOB_KEY, JSON.stringify(jobLogs));
      renderHistory();
    }

    function exportCSV() {
      const headers = ['Fecha','Tipo','Sesión #','Área','Curso','Temas','Horas Estudio','Ejercicios Propios','Ejercicios Ayuda','Horas Empleo','Aplicaciones','Notas'];
      const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const rows = [
        ...studySessions.map(s => [s.date,'Estudio',s.sessionNumber,s.area,s.course,s.topics,s.studyHours,s.soloExercises,s.guidedExercises,'','',s.notes].map(esc).join(',')),
        ...jobLogs.map(j => [j.date,'Empleo Remoto','','','','','','','',j.jobSearchHours,j.jobApplications,j.notes].map(esc).join(','))
      ];
      const blob = new Blob(['\\uFEFF' + headers.map(esc).join(',') + '\\r\\n' + rows.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bitacora-privado-im-' + todayISO() + '.csv';
      a.click();
    }

    document.getElementById('s-date').value = todayISO();
    document.getElementById('j-date').value = todayISO();
    document.getElementById('s-num').value = nextSessionFor(todayISO());
    document.getElementById('s-date').addEventListener('change', function() {
      document.getElementById('s-num').value = nextSessionFor(this.value);
    });
    document.getElementById('s-area').addEventListener('change', updateCourseList);
    updateCourseList();

    document.getElementById('study-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const dt = document.getElementById('s-date').value;
      studySessions.unshift({
        id: 's-' + Date.now(),
        date: dt,
        sessionNumber: parseInt(document.getElementById('s-num').value, 10) || 1,
        area: document.getElementById('s-area').value,
        course: document.getElementById('s-course').value.trim(),
        topics: document.getElementById('s-topics').value.trim(),
        studyHours: parseFloat(document.getElementById('s-hours').value) || 0,
        soloExercises: parseInt(document.getElementById('s-solo').value, 10) || 0,
        guidedExercises: parseInt(document.getElementById('s-guided').value, 10) || 0,
        notes: document.getElementById('s-notes').value.trim(),
        createdAt: new Date().toISOString()
      });
      localStorage.setItem(STUDY_KEY, JSON.stringify(studySessions));
      this.reset();
      document.getElementById('s-date').value = dt;
      document.getElementById('s-num').value = nextSessionFor(dt);
      updateCourseList();
      switchTab('dashboard');
    });

    document.getElementById('job-form').addEventListener('submit', function(e) {
      e.preventDefault();
      const dt = document.getElementById('j-date').value;
      jobLogs.unshift({
        id: 'j-' + Date.now(),
        date: dt,
        jobSearchHours: parseFloat(document.getElementById('j-hours').value) || 0,
        jobApplications: parseInt(document.getElementById('j-apps').value, 10) || 0,
        notes: document.getElementById('j-notes').value.trim(),
        createdAt: new Date().toISOString()
      });
      localStorage.setItem(JOB_KEY, JSON.stringify(jobLogs));
      this.reset();
      document.getElementById('j-date').value = dt;
      switchTab('dashboard');
    });

    renderDashboard();
  <\/script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  triggerDownload(blob, `bitacora-privado-im-${getTodayISO()}.html`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
