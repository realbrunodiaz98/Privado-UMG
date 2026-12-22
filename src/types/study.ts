export type StudyArea =
  | 'Diseño Mecánico'
  | 'Conversión de Energía'
  | 'Procesos de Fabricación';

export const STUDY_AREAS: readonly StudyArea[] = [
  'Diseño Mecánico',
  'Conversión de Energía',
  'Procesos de Fabricación',
] as const;

export const AREA_META: Record<
  StudyArea,
  {
    shortLabel: string;
    referenceBook: string;
    accentHex: string;
    barClass: string;
    textClass: string;
  }
> = {
  'Diseño Mecánico': {
    shortLabel: 'Diseño',
    referenceBook: 'Shigley · Hibbeler · Elementos de Máquinas',
    accentHex: '#38BDF8',
    barClass: 'bg-sky-400',
    textClass: 'text-sky-400',
  },
  'Conversión de Energía': {
    shortLabel: 'Energía',
    referenceBook: 'Çengel · Fluidos · Transferencia de Calor',
    accentHex: '#F59E0B',
    barClass: 'bg-amber-400',
    textClass: 'text-amber-400',
  },
  'Procesos de Fabricación': {
    shortLabel: 'Fabricación',
    referenceBook: 'Groover · Callister · Maquinado y Metalurgia',
    accentHex: '#10B981',
    barClass: 'bg-emerald-400',
    textClass: 'text-emerald-400',
  },
};

export const DEFAULT_COURSES_BY_AREA: Record<StudyArea, string[]> = {
  'Diseño Mecánico': [
    'Shigley — Diseño en Ingeniería Mecánica',
    'Mecánica de Materiales (Hibbeler / Beer)',
    'Elementos de Máquinas y Transmisiones',
    'Análisis de Esfuerzos y Teorías de Falla',
    'Estática y Dinámica de Mecanismos',
    'Vibraciones Mecánicas',
  ],
  'Conversión de Energía': [
    'Termodinámica (Çengel & Boles)',
    'Mecánica de Fluidos (White / Mott)',
    'Transferencia de Calor (Incropera / Çengel)',
    'Ciclos de Potencia y Refrigeración',
    'Turbomáquinas y Sistemas Hidráulicos',
    'Eficiencia y Auditoría Energética',
  ],
  'Procesos de Fabricación': [
    'Manufactura Moderna (Groover)',
    'Ciencia e Ingeniería de Materiales (Callister)',
    'Procesos de Maquinado y CNC',
    'Fundición, Conformado y Soldadura',
    'Metrología, Tolerancias y Control de Calidad',
    'Tratamientos Térmicos y Metalurgia',
  ],
};

export const WEEKLY_STUDY_GOAL_HOURS = 40;
export const WEEKLY_JOB_GOAL_HOURS = 10;

export interface CourseItem {
  id: string;
  area: StudyArea;
  name: string;
}

export interface StudySessionEntry {
  id: string;
  date: string; // YYYY-MM-DD (local date)
  sessionNumber: number; // 1, 2, 3...
  area: StudyArea;
  course: string;
  topics: string;
  studyHours: number;
  soloExercises: number;
  guidedExercises: number;
  notes: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface JobSearchEntry {
  id: string;
  date: string; // YYYY-MM-DD (local date)
  jobSearchHours: number;
  jobApplications: number;
  notes: string;
  createdAt: string;
  isDemo?: boolean;
}

export type PlanStatusLevel = 'Adelantado' | 'A tiempo' | 'Atrasado' | 'Sin registros';

export type DiagnosticClassification =
  | 'Fortaleza'
  | 'En consolidación'
  | 'Debilidad'
  | 'Sin ejercicios';

export interface AreaDiagnostic {
  area: StudyArea;
  totalHours: number;
  sessions: number;
  soloExercises: number;
  guidedExercises: number;
  totalExercises: number;
  autonomyRate: number | null; // 0 to 1
  classification: DiagnosticClassification;
  hoursShare: number; // 0 to 1
  isNeglected: boolean;
}

export interface CourseDiagnostic {
  area: StudyArea;
  course: string;
  totalHours: number;
  sessions: number;
  soloExercises: number;
  guidedExercises: number;
  totalExercises: number;
  autonomyRate: number | null;
  classification: DiagnosticClassification;
}

export interface StreakMetrics {
  currentStreak: number;
  bestStreak: number;
  studiedToday: boolean;
  totalStudyDays: number;
  lastStudyDate: string | null;
}

export interface WeeklyPlanMetrics {
  weekStartISO: string;
  weekEndISO: string;
  dayOfWeekIndex: number; // 1 (Mon) to 7 (Sun)
  daysRemainingIncludingToday: number;
  weekStudyHours: number;
  weekJobHours: number;
  weekApplications: number;
  expectedStudyToDate: number;
  expectedJobToDate: number;
  studyGoalHours: number;
  jobGoalHours: number;
  studyRemaining: number;
  jobRemaining: number;
  dailyStudyNeeded: number;
  dailyJobNeeded: number;
  status: PlanStatusLevel;
  statusDetail: string;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  shortWeekday: string;
  studyHours: number;
  jobSearchHours: number;
  applications: number;
  soloExercises: number;
  guidedExercises: number;
}
