import {
  COURSE_STATUS_ORDER,
  CourseItem,
  CourseStatus,
  JobSearchEntry,
  OFFICIAL_COURSES_BY_AREA,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { addDaysISO, getTodayISO } from './analytics';

const LEGACY_LOGS_KEY = 'privado_im_study_logs_v1';
const STUDY_SESSIONS_KEY = 'privado_im_study_sessions_v2';
const JOB_LOGS_KEY = 'privado_im_job_logs_v2';
const COURSES_CATALOG_V3_KEY = 'privado_im_courses_catalog_v3';

function normalizeStoredArea(area: string | undefined): StudyArea {
  if (area === 'Conservación de Energía' || area === 'Conversión de Energía') {
    return 'Conversión de Energía';
  }
  if (area && (STUDY_AREAS as readonly string[]).includes(area)) {
    return area as StudyArea;
  }
  return 'Conversión de Energía';
}

function normalizeCourseStatus(status: unknown): CourseStatus {
  if (typeof status === 'string' && (COURSE_STATUS_ORDER as readonly string[]).includes(status)) {
    return status as CourseStatus;
  }
  return 'Pendiente';
}

export function generateLocalCourseId(seed?: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `course_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }
  return `course_${Date.now()}_${seed ?? Math.random().toString(36).slice(2, 8)}`;
}

export function buildDefaultCoursesForArea(area: StudyArea): CourseItem[] {
  return OFFICIAL_COURSES_BY_AREA[area].map((item, idx) => ({
    id: generateLocalCourseId(`${idx}`),
    area,
    name: item.name,
    status: item.initialStatus,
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
 * Preserves all existing v2 data and automatically migrates legacy v1 entries if present.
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
              oralDefenseRounds: Math.max(0, Math.round(Number(item.oralDefenseRounds) || 0)),
              oralQuestionsPerRound: Math.max(
                0,
                Math.round(Number(item.oralQuestionsPerRound) || 0)
              ),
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
 * Loads the 23 official courses and their progress statuses from LocalStorage.
 * Seeds the exact official initial states once when no saved configuration exists yet.
 */
export function loadCourseCatalog(): CourseItem[] {
  try {
    const rawCatalog = window.localStorage.getItem(COURSES_CATALOG_V3_KEY);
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
          status: normalizeCourseStatus(entry.status),
        });
      }
      return items;
    }

    // First-time seed with the 23 official private-exam courses and initial statuses
    const seeded: CourseItem[] = STUDY_AREAS.flatMap((area) => buildDefaultCoursesForArea(area));
    saveCourseCatalog(seeded);
    return seeded;
  } catch {
    return STUDY_AREAS.flatMap((area) => buildDefaultCoursesForArea(area));
  }
}

export function saveCourseCatalog(items: CourseItem[]): void {
  try {
    window.localStorage.setItem(COURSES_CATALOG_V3_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Generates realistic sample study sessions aligned with the official courses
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
      area: 'Conversión de Energía',
      course: 'Transferencia de calor',
      topics: 'Conducción radial en cilindros y convección forzada interna',
      studyHours: 2.75,
      soloExercises: 7,
      guidedExercises: 2,
      notes: 'Cerrado con Hoja Maestra y repaso oral de correlaciones de Nusselt.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-2`,
      date: addDaysISO(todayISO, -4),
      sessionNumber: 2,
      area: 'Procesos de Fabricación',
      course: 'Ciencia de los materiales',
      topics: 'Diagrama Hierro-Carbono y microestructuras de acero',
      studyHours: 1.5,
      soloExercises: 4,
      guidedExercises: 1,
      notes: 'Sesión ligera de tarde; fases ferrita, perlita y martensita claras.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-3`,
      date: addDaysISO(todayISO, -3),
      sessionNumber: 1,
      area: 'Conversión de Energía',
      course: 'Plantas de vapor',
      topics: 'Ciclo Rankine con recalentamiento y regeneración',
      studyHours: 3.25,
      soloExercises: 3,
      guidedExercises: 5,
      notes: 'Me trabé interpolando en tablas de vapor sobrecalentado; repasar balances en calentadores abiertos.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-4`,
      date: addDaysISO(todayISO, -2),
      sessionNumber: 1,
      area: 'Diseño Mecánico',
      course: 'Mecánica de sólidos I',
      topics: 'Esfuerzos combinados, círculo de Mohr y teoría de von Mises',
      studyHours: 2.5,
      soloExercises: 6,
      guidedExercises: 2,
      notes: 'Dominé bien von Mises; revisar convención de signos en cortante transversal.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-5`,
      date: addDaysISO(todayISO, -1),
      sessionNumber: 1,
      area: 'Conversión de Energía',
      course: 'Plantas de vapor',
      topics: 'Eficiencia térmica, irreversibilidad en turbinas y bombas',
      studyHours: 2.25,
      soloExercises: 5,
      guidedExercises: 2,
      notes: 'Ya salen mucho más fluidos los balances de entalpía sin ver la solución.',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-s-${stamp}-6`,
      date: todayISO,
      sessionNumber: 1,
      area: 'Diseño Mecánico',
      course: 'Mecánica de sólidos I',
      topics: 'Torsión en ejes, flexión asimétrica y deflexión en vigas',
      studyHours: 2.5,
      soloExercises: 6,
      guidedExercises: 1,
      notes: 'Buen avance hacia la Hoja Maestra de Sólidos I.',
      createdAt: now,
      isDemo: true,
    },
  ];

  const jobLogs: JobSearchEntry[] = [
    {
      id: `demo-j-${stamp}-1`,
      date: addDaysISO(todayISO, -3),
      jobSearchHours: 1.5,
      jobApplications: 4,
      notes: 'Ajusté CV en inglés para roles de Mechanical Design Engineer (SolidWorks/FEA).',
      createdAt: now,
      isDemo: true,
    },
    {
      id: `demo-j-${stamp}-2`,
      date: addDaysISO(todayISO, -1),
      jobSearchHours: 1.5,
      jobApplications: 3,
      notes: 'Seguimiento a reclutadores de diseño CAD remoto.',
      createdAt: now,
      isDemo: true,
    },
  ];

  return { studySessions, jobLogs };
}
