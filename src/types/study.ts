export type StudyArea =
  | 'Conversión de Energía'
  | 'Diseño Mecánico'
  | 'Procesos de Fabricación';

export type CourseStatus = 'Pendiente' | 'En progreso' | 'Cerrado';

export const COURSE_STATUS_ORDER: readonly CourseStatus[] = [
  'Pendiente',
  'En progreso',
  'Cerrado',
] as const;

export const STUDY_AREAS: readonly StudyArea[] = [
  'Conversión de Energía',
  'Diseño Mecánico',
  'Procesos de Fabricación',
] as const;

export const AREA_META: Record<
  StudyArea,
  {
    shortLabel: string;
    referenceBook: string;
    accentHex: string;
    barClass: string;
    inProgressBarClass: string;
    textClass: string;
    borderAccentClass: string;
  }
> = {
  'Conversión de Energía': {
    shortLabel: 'Energía',
    referenceBook: 'Termodinámica · Transferencia · Máquinas Térmicas y Eléctricas',
    accentHex: '#F59E0B',
    barClass: 'bg-amber-400',
    inProgressBarClass: 'bg-amber-400/35',
    textClass: 'text-amber-400',
    borderAccentClass: 'border-amber-400/60',
  },
  'Diseño Mecánico': {
    shortLabel: 'Diseño',
    referenceBook: 'Sólidos · Mecanismos · Vibraciones · Diseño de Máquinas',
    accentHex: '#38BDF8',
    barClass: 'bg-sky-400',
    inProgressBarClass: 'bg-sky-400/35',
    textClass: 'text-sky-400',
    borderAccentClass: 'border-sky-400/60',
  },
  'Procesos de Fabricación': {
    shortLabel: 'Fabricación',
    referenceBook: 'Materiales · Metalurgia · Procesos · CAM',
    accentHex: '#10B981',
    barClass: 'bg-emerald-400',
    inProgressBarClass: 'bg-emerald-400/35',
    textClass: 'text-emerald-400',
    borderAccentClass: 'border-emerald-400/60',
  },
};

export interface OfficialCourseSeed {
  name: string;
  initialStatus: CourseStatus;
}

export const OFFICIAL_COURSES_BY_AREA: Record<StudyArea, readonly OfficialCourseSeed[]> = {
  'Conversión de Energía': [
    { name: 'Termodinámica I', initialStatus: 'Cerrado' },
    { name: 'Termodinámica II', initialStatus: 'Cerrado' },
    { name: 'Transferencia de calor', initialStatus: 'Cerrado' },
    { name: 'Plantas de vapor', initialStatus: 'En progreso' },
    { name: 'Motores de combustión interna', initialStatus: 'Pendiente' },
    { name: 'Refrigeración y aire acondicionado', initialStatus: 'Pendiente' },
    { name: 'Eficiencia energética', initialStatus: 'Pendiente' },
    { name: 'Ingeniería eléctrica I', initialStatus: 'Pendiente' },
    { name: 'Ingeniería eléctrica II', initialStatus: 'Pendiente' },
    { name: 'Motores eléctricos [nuevo]', initialStatus: 'Pendiente' },
    { name: 'Máquinas accionadas por energía no convencional [nuevo]', initialStatus: 'Pendiente' },
  ],
  'Diseño Mecánico': [
    { name: 'Mecánica de sólidos I', initialStatus: 'En progreso' },
    { name: 'Mecánica de sólidos II', initialStatus: 'Pendiente' },
    { name: 'Mecanismos', initialStatus: 'Pendiente' },
    { name: 'Teoría de Vibraciones', initialStatus: 'Pendiente' },
    { name: 'Diseño de Máquinas I', initialStatus: 'Pendiente' },
    { name: 'Diseño de Máquinas II', initialStatus: 'Pendiente' },
    { name: 'Diseño de Máquinas III', initialStatus: 'Pendiente' },
  ],
  'Procesos de Fabricación': [
    { name: 'Ciencia de los materiales', initialStatus: 'En progreso' },
    { name: 'Metalurgia Mecánica', initialStatus: 'Pendiente' },
    { name: 'Procesos de Fabricación I', initialStatus: 'Pendiente' },
    { name: 'Procesos de Fabricación II', initialStatus: 'Pendiente' },
    { name: 'Fabricación Asistida por Computadora', initialStatus: 'Pendiente' },
  ],
};

export const DEFAULT_COURSES_BY_AREA: Record<StudyArea, string[]> = {
  'Conversión de Energía': OFFICIAL_COURSES_BY_AREA['Conversión de Energía'].map((c) => c.name),
  'Diseño Mecánico': OFFICIAL_COURSES_BY_AREA['Diseño Mecánico'].map((c) => c.name),
  'Procesos de Fabricación': OFFICIAL_COURSES_BY_AREA['Procesos de Fabricación'].map(
    (c) => c.name
  ),
};

export const MILESTONE_MASTERS_START_ISO = '2027-01-11';
export const MILESTONE_PRIVATE_EXAM_ISO = '2027-01-30';
export const PRE_MASTERS_AREAS: readonly StudyArea[] = [
  'Conversión de Energía',
  'Diseño Mecánico',
] as const;

export const WEEKLY_STUDY_GOAL_HOURS = 40;
export const WEEKLY_JOB_GOAL_HOURS = 10;

export interface CourseItem {
  id: string;
  area: StudyArea;
  name: string;
  status: CourseStatus;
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
  oralDefenseRounds?: number;
  oralQuestionsPerRound?: number;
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
  last7DaysAvgHours: number;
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
