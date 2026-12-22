import {
  CourseItem,
  DEFAULT_COURSES_BY_AREA,
  JobSearchEntry,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { addDaysISO, getTodayISO } from './analytics';

const LEGACY_LOGS_KEY = 'privado_im_study_logs_v1';
const STUDY_SESSIONS_KEY = 'privado_im_study_sessions_v2';
const JOB_LOGS_KEY = 'privado_im_job_logs_v2';
const LEGACY_CUSTOM_COURSES_KEY = 'privado_im_custom_courses_v1';
const COURSES_CATALOG_KEY = 'privado_im_courses_catalog_v2';

function normalizeStoredArea(area: string | undefined): StudyArea {
  if (area === 'Conservación de Energía' || area === 'Conversión de Energía') {
    return 'Conversión de Energía';
  }
  if (area && (STUDY_AREAS as readonly string[]).includes(area)) {
    return area as StudyArea;
  }
  return 'Diseño Mecánico';
}

export function generateLocalCourseId(seed?: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `course_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }
  return `course_${Date.now()}_${seed ?? Math.random().toString(36).slice(2, 8)}`;
}

export function buildDefaultCoursesForArea(area: StudyArea): CourseItem[] {
  return DEFAULT_COURSES_BY_AREA[area].map((name, idx) => ({
    id: generateLocalCourseId(`${idx}`),
    area,
    name,
  }));
}

interface LegacyLogEntry {
  id?: string;
  date?: string;
  area?: StudyArea;
  course?: string;
  topics?: string;
  studyHours?: number;
  soloExercises?: number;
  guidedExercises?: number;
  jobSearchHours?: number;
  jobApplications?: number;
  notes?: string;
  createdAt?: string;
  isDemo?: boolean;
}

/**
 * Loads study sessions and job logs from LocalStorage.
 * Automatically migrates any legacy v1 combined entries so no user progress is lost.
 */
export function loadStoredData(): {
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
} {
  try {
    const rawStudy = window.localStorage.getItem(STUDY_SESSIONS_KEY);
    const rawJob = window.localStorage.getItem(JOB_LOGS_KEY);

    if (rawStudy !== null || rawJob !== null) {
      const parsedStudy = rawStudy ? JSON.parse(rawStudy) : [];
      const parsedJob = rawJob ? JSON.parse(rawJob) : [];

      const studySessions: StudySessionEntry[] = Array.isArray(parsedStudy)
        ? parsedStudy
            .filter(
              (item): item is StudySessionEntry =>
                Boolean(item && typeof item.id === 'string' && typeof item.date === 'string')
            )
            .map((item) => ({
              ...item,
              area: normalizeStoredArea(item.area),
            }))
        : [];

      const jobLogs: JobSearchEntry[] = Array.isArray(parsedJob)
        ? parsedJob.filter(
            (item): item is JobSearchEntry =>
              Boolean(item && typeof item.id === 'string' && typeof item.date === 'string')
          )
        : [];

      return { studySessions, jobLogs };
    }

    // Migrate legacy v1 records if present
    const rawLegacy = window.localStorage.getItem(LEGACY_LOGS_KEY);
    if (!rawLegacy) {
      return { studySessions: [], jobLogs: [] };
    }

    const parsedLegacy = JSON.parse(rawLegacy);
    if (!Array.isArray(parsedLegacy)) {
      return { studySessions: [], jobLogs: [] };
    }

    const studySessions: StudySessionEntry[] = [];
    const jobLogs: JobSearchEntry[] = [];
    const sessionCounterByDate = new Map<string, number>();

    const chronological = [...(parsedLegacy as LegacyLogEntry[])].sort((a, b) =>
      String(a.date ?? '').localeCompare(String(b.date ?? ''))
    );

    for (const item of chronological) {
      if (!item || typeof item.date !== 'string') continue;
      const baseId = typeof item.id === 'string' ? item.id : `mig-${Date.now()}-${Math.random()}`;
      const createdAt = typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString();

      const studyHrs = Number(item.studyHours) || 0;
      const jobHrs = Number(item.jobSearchHours) || 0;
      const jobApps = Number(item.jobApplications) || 0;

      if (studyHrs > 0 || (item.course && item.course.trim())) {
        const nextNum = (sessionCounterByDate.get(item.date) ?? 0) + 1;
        sessionCounterByDate.set(item.date, nextNum);

        studySessions.push({
          id: `${baseId}-s`,
          date: item.date,
          sessionNumber: nextNum,
          area: normalizeStoredArea(item.area),
          course: String(item.course ?? '').trim() || 'Curso general',
          topics: String(item.topics ?? '').trim(),
          studyHours: studyHrs,
          soloExercises: Number(item.soloExercises) || 0,
          guidedExercises: Number(item.guidedExercises) || 0,
          notes: String(item.notes ?? '').trim(),
          createdAt,
          isDemo: item.isDemo,
        });
      }

      if (jobHrs > 0 || jobApps > 0) {
        jobLogs.push({
          id: `${baseId}-j`,
          date: item.date,
          jobSearchHours: jobHrs,
          jobApplications: jobApps,
          notes: '',
          createdAt,
          isDemo: item.isDemo,
        });
      }
    }

    saveStudySessions(studySessions);
    saveJobLogs(jobLogs);
    return { studySessions, jobLogs };
  } catch {
    return { studySessions: [], jobLogs: [] };
  }
}

export function saveStudySessions(entries: StudySessionEntry[]): void {
  try {
    window.localStorage.setItem(STUDY_SESSIONS_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveJobLogs(entries: JobSearchEntry[]): void {
  try {
    window.localStorage.setItem(JOB_LOGS_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Loads the editable course catalog from LocalStorage.
 * Seeds defaults (plus any legacy custom courses) once on first load so deletions persist.
 */
export function loadCourseCatalog(): CourseItem[] {
  try {
    const rawCatalog = window.localStorage.getItem(COURSES_CATALOG_KEY);
    if (rawCatalog !== null) {
      const parsed = JSON.parse(rawCatalog);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set<string>();
      const items: CourseItem[] = [];
      for (const entry of parsed) {
        if (!entry || typeof entry.name !== 'string') continue;
        const name = entry.name.trim();
        if (!name) continue;
        const area = normalizeStoredArea(typeof entry.area === 'string' ? entry.area : undefined);
        const key = `${area}::${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : generateLocalCourseId(),
          area,
          name,
        });
      }
      return items;
    }

    // First-time initialization: seed defaults + migrate any legacy custom courses
    const seeded: CourseItem[] = [];
    const seen = new Set<string>();
    const addUnique = (area: StudyArea, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const key = `${area}::${trimmed.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      seeded.push({
        id: generateLocalCourseId(),
        area,
        name: trimmed,
      });
    };

    const rawLegacyCustom = window.localStorage.getItem(LEGACY_CUSTOM_COURSES_KEY);
    if (rawLegacyCustom) {
      try {
        const parsedLegacy = JSON.parse(rawLegacyCustom) as Record<string, unknown>;
        for (const [rawArea, list] of Object.entries(parsedLegacy)) {
          if (!Array.isArray(list)) continue;
          const targetArea = normalizeStoredArea(rawArea);
          for (const item of list) {
            if (typeof item === 'string') addUnique(targetArea, item);
          }
        }
      } catch {
        // Ignore malformed legacy custom courses
      }
    }

    for (const area of STUDY_AREAS) {
      for (const defaultName of DEFAULT_COURSES_BY_AREA[area]) {
        addUnique(area, defaultName);
      }
    }

    saveCourseCatalog(seeded);
    return seeded;
  } catch {
    return STUDY_AREAS.flatMap((area) => buildDefaultCoursesForArea(area));
  }
}

export function saveCourseCatalog(items: CourseItem[]): void {
  try {
    window.localStorage.setItem(COURSES_CATALOG_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Generates realistic sample study sessions (including 2 areas on the same day)
 * and independent remote job search logs when the user clicks "Cargar semana de ejemplo".
 */
export function createSampleData(todayISO: string = getTodayISO()): {
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
} {
  const now = new Date().toISOString();
  const stamp = Date.now();

  const studySessions: StudySessionEntry[] = [
    {
      id: `demo-s-${stamp}-1`,
      date: addDaysISO(todayISO, -4),
      sessionNumber: 1,
      area: 'Diseño Mecánico',
      course: 'Shigley — Diseño en Ingeniería Mecánica',
      topics: 'Cap. 3 y 5: Esfuerzos combinados, círculo de Mohr y teoría de von Mises',
      studyHours: 3.0,
      soloExercises: 7,
      guidedExercises: 2,
      notes: 'Dominé bien von Mises; revisar convención de signos en cortante transversal.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-2`,
      date: addDaysISO(todayISO, -4),
      sessionNumber: 2,
      area: 'Procesos de Fabricación',
      course: 'Manufactura Moderna (Groover)',
      topics: 'Cap. 21: Teoría de corte ortogonal de Merchant y vida de herramienta de Taylor',
      studyHours: 1.5,
      soloExercises: 4,
      guidedExercises: 1,
      notes: 'Sesión ligera de tarde; ecuación de Taylor muy fluida.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-3`,
      date: addDaysISO(todayISO, -3),
      sessionNumber: 1,
      area: 'Conversión de Energía',
      course: 'Termodinámica (Çengel & Boles)',
      topics: 'Cap. 7 y 9: Balance de entropía en turbinas y ciclo Brayton ideal',
      studyHours: 3.5,
      soloExercises: 3,
      guidedExercises: 6,
      notes: 'Me trabé interpolando en tablas de vapor sobrecalentado; repasar irreversibilidad.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-4`,
      date: addDaysISO(todayISO, -2),
      sessionNumber: 1,
      area: 'Diseño Mecánico',
      course: 'Elementos de Máquinas y Transmisiones',
      topics: 'Cap. 6: Fatiga de alto ciclaje, factores de Marin y criterio de Goodman',
      studyHours: 3.5,
      soloExercises: 6,
      guidedExercises: 2,
      notes: 'Me dio hambre a las 11am y bajó el ritmo; llevar snack antes del cierre.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-5`,
      date: addDaysISO(todayISO, -2),
      sessionNumber: 2,
      area: 'Procesos de Fabricación',
      course: 'Metrología, Tolerancias y Control de Calidad',
      topics: 'Ajustes ISO H7/g6 y tolerancias geométricas GD&T básicas',
      studyHours: 1.5,
      soloExercises: 5,
      guidedExercises: 1,
      notes: 'Repaso ligero en la tarde después de buscar empleo.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-6`,
      date: addDaysISO(todayISO, -1),
      sessionNumber: 1,
      area: 'Conversión de Energía',
      course: 'Transferencia de Calor (Incropera / Çengel)',
      topics: 'Cap. 3 y 8: Conducción radial en cilindros y convección forzada interna',
      studyHours: 3.5,
      soloExercises: 2,
      guidedExercises: 5,
      notes: 'Cuello de botella eligiendo correlaciones de Nusselt según régimen laminar/turbulento.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-7`,
      date: todayISO,
      sessionNumber: 1,
      area: 'Diseño Mecánico',
      course: 'Mecánica de Materiales (Hibbeler / Beer)',
      topics: 'Cap. 8 y 13: Área neta de esfuerzo en placas con agujeros y pandeo de Euler',
      studyHours: 3.0,
      soloExercises: 6,
      guidedExercises: 2,
      notes: 'Al inicio me trabé en el factor de concentración Kt del área neta, luego salió fluido.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-8`,
      date: todayISO,
      sessionNumber: 2,
      area: 'Procesos de Fabricación',
      course: 'Ciencia e Ingeniería de Materiales (Callister)',
      topics: 'Diagrama Hierro-Carbono y tratamientos térmicos de temple y revenido',
      studyHours: 1.5,
      soloExercises: 4,
      guidedExercises: 1,
      notes: 'Sesión 2 de la tarde, buen repaso visual de fases.',
      createdAt: now,
      isDemo: true,
    },
  ];

  const jobLogs: JobSearchEntry[] = [
    {
      id: `demo-j-${stamp}-1`,
      date: addDaysISO(todayISO, -4),
      jobSearchHours: 2.0,
      jobApplications: 5,
      notes: 'Ajusté CV en inglés para roles de Mechanical Design Engineer (SolidWorks/FEA).',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-j-${stamp}-2`,
      date: addDaysISO(todayISO, -3),
      jobSearchHours: 1.5,
      jobApplications: 4,
      notes: 'Apliqué a vacantes remotas en LinkedIn y Wellfound.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-j-${stamp}-3`,
      date: addDaysISO(todayISO, -2),
      jobSearchHours: 2.0,
      jobApplications: 6,
      notes: 'Subí renders de ensamblaje mecánico al portafolio.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-j-${stamp}-4`,
      date: addDaysISO(todayISO, -1),
      jobSearchHours: 1.5,
      jobApplications: 4,
      notes: 'Seguimiento a dos reclutadores de diseño CAD remoto.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-j-${stamp}-5`,
      date: todayISO,
      jobSearchHours: 1.5,
      jobApplications: 3,
      notes: 'Bloque intermedio entre sesión 1 y sesión 2 de estudio.',
      createdAt: now,
      isDemo: true,
    },
  ];

  return { studySessions, jobLogs };
}
