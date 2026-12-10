import {
  AreaDiagnostic,
  CourseDiagnostic,
  DailySeriesPoint,
  DiagnosticClassification,
  JobSearchEntry,
  PlanStatusLevel,
  STUDY_AREAS,
  StreakMetrics,
  StudyArea,
  StudySessionEntry,
  WEEKLY_JOB_GOAL_HOURS,
  WEEKLY_STUDY_GOAL_HOURS,
  WeeklyPlanMetrics,
} from '../types/study';

const WEEKDAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/** Returns today's date in YYYY-MM-DD using the user's local timezone. */
export function getTodayISO(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Converts YYYY-MM-DD to a UTC day number immune to DST changes. */
export function isoToDayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Converts a UTC day number back to YYYY-MM-DD. */
export function dayNumberToISO(dayNum: number): string {
  const date = new Date(dayNum * 86_400_000);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(isoDate: string, offsetDays: number): string {
  return dayNumberToISO(isoToDayNumber(isoDate) + offsetDays);
}

/** Returns Monday of the ISO week containing isoDate. */
export function getStartOfWeekISO(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun .. 6=Sat
  const daysSinceMonday = utcDay === 0 ? 6 : utcDay - 1;
  return addDaysISO(isoDate, -daysSinceMonday);
}

export function formatShortDateEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTHS_ES[m - 1]}`;
}

export function formatFullDateEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const weekday = WEEKDAYS_ES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d} ${MONTHS_ES[m - 1]} ${y}`;
}

export function getShortWeekdayEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return WEEKDAYS_ES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Returns the next unused session number (1, 2, 3...) for a given date. */
export function getNextSessionNumberForDate(
  studySessions: StudySessionEntry[],
  dateISO: string
): number {
  const nums = studySessions
    .filter((s) => s.date === dateISO)
    .map((s) => Number(s.sessionNumber) || 1);
  if (nums.length === 0) return 1;
  return Math.max(...nums) + 1;
}

/**
 * Calculates consecutive study days (streak).
 * A day counts if total studyHours across all study sessions on that date > 0.
 */
export function calculateStreaks(
  studySessions: StudySessionEntry[],
  todayISO: string = getTodayISO()
): StreakMetrics {
  const hoursByDay = new Map<string, number>();

  for (const entry of studySessions) {
    if (!entry.date) continue;
    const prev = hoursByDay.get(entry.date) ?? 0;
    hoursByDay.set(entry.date, prev + (Number(entry.studyHours) || 0));
  }

  const studyDayNumbers = Array.from(hoursByDay.entries())
    .filter(([, hours]) => hours > 0)
    .map(([date]) => isoToDayNumber(date))
    .sort((a, b) => a - b);

  if (studyDayNumbers.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      studiedToday: false,
      totalStudyDays: 0,
      lastStudyDate: null,
    };
  }

  const daySet = new Set(studyDayNumbers);
  const todayNum = isoToDayNumber(todayISO);
  const studiedToday = daySet.has(todayNum);

  let bestStreak = 1;
  let running = 1;
  for (let i = 1; i < studyDayNumbers.length; i++) {
    if (studyDayNumbers[i] - studyDayNumbers[i - 1] === 1) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 1;
    }
  }

  let currentStreak = 0;
  let cursor = studiedToday ? todayNum : todayNum - 1;
  while (daySet.has(cursor)) {
    currentStreak += 1;
    cursor -= 1;
  }

  return {
    currentStreak,
    bestStreak,
    studiedToday,
    totalStudyDays: studyDayNumbers.length,
    lastStudyDate: dayNumberToISO(studyDayNumbers[studyDayNumbers.length - 1]),
  };
}

/**
 * Evaluates weekly pacing against 24h study + 10h remote job search targets.
 * Week runs Monday -> Sunday.
 */
export function calculateWeeklyPlan(
  studySessions: StudySessionEntry[],
  jobLogs: JobSearchEntry[],
  todayISO: string = getTodayISO()
): WeeklyPlanMetrics {
  const weekStartISO = getStartOfWeekISO(todayISO);
  const weekEndISO = addDaysISO(weekStartISO, 6);
  const startNum = isoToDayNumber(weekStartISO);
  const endNum = isoToDayNumber(weekEndISO);
  const todayNum = isoToDayNumber(todayISO);

  const dayOfWeekIndex = Math.min(7, Math.max(1, todayNum - startNum + 1));
  const daysRemainingIncludingToday = Math.max(1, 7 - dayOfWeekIndex + 1);

  let weekStudyHours = 0;
  let weekJobHours = 0;
  let weekApplications = 0;
  let weekEntryCount = 0;

  for (const session of studySessions) {
    const num = isoToDayNumber(session.date);
    if (num >= startNum && num <= endNum) {
      weekStudyHours += Number(session.studyHours) || 0;
      weekEntryCount += 1;
    }
  }

  for (const job of jobLogs) {
    const num = isoToDayNumber(job.date);
    if (num >= startNum && num <= endNum) {
      weekJobHours += Number(job.jobSearchHours) || 0;
      weekApplications += Number(job.jobApplications) || 0;
      weekEntryCount += 1;
    }
  }

  const expectedStudyToDate = (WEEKLY_STUDY_GOAL_HOURS / 7) * dayOfWeekIndex;
  const expectedJobToDate = (WEEKLY_JOB_GOAL_HOURS / 7) * dayOfWeekIndex;
  const expectedCombined = expectedStudyToDate + expectedJobToDate;
  const actualCombined = weekStudyHours + weekJobHours;

  const studyRemaining = Math.max(0, WEEKLY_STUDY_GOAL_HOURS - weekStudyHours);
  const jobRemaining = Math.max(0, WEEKLY_JOB_GOAL_HOURS - weekJobHours);
  const dailyStudyNeeded = studyRemaining / daysRemainingIncludingToday;
  const dailyJobNeeded = jobRemaining / daysRemainingIncludingToday;

  let status: PlanStatusLevel = 'Sin registros';
  let statusDetail = 'Registra tu primera sesión semanal para evaluar el ritmo.';

  if (weekEntryCount > 0 || studySessions.length > 0 || jobLogs.length > 0) {
    const studyRatio = expectedStudyToDate > 0 ? weekStudyHours / expectedStudyToDate : 0;
    const jobRatio = expectedJobToDate > 0 ? weekJobHours / expectedJobToDate : 0;
    const combinedRatio = expectedCombined > 0 ? actualCombined / expectedCombined : 0;

    if (
      (weekStudyHours >= WEEKLY_STUDY_GOAL_HOURS && weekJobHours >= WEEKLY_JOB_GOAL_HOURS) ||
      (combinedRatio >= 1.08 && studyRatio >= 1.0 && jobRatio >= 0.85)
    ) {
      status = 'Adelantado';
      const aheadHours = Math.max(0, actualCombined - expectedCombined);
      statusDetail = `Superas el ritmo esperado al día ${dayOfWeekIndex}/7 por +${aheadHours.toFixed(1)} h acumuladas.`;
    } else if (combinedRatio >= 0.85 && studyRatio >= 0.8) {
      status = 'A tiempo';
      statusDetail = `Ritmo sólido al día ${dayOfWeekIndex}/7. Te faltan ${studyRemaining.toFixed(1)} h de estudio y ${jobRemaining.toFixed(1)} h de empleo.`;
    } else {
      status = 'Atrasado';
      const deficit = Math.max(0, expectedCombined - actualCombined);
      statusDetail = `Déficit de ${deficit.toFixed(1)} h respecto al ritmo del día ${dayOfWeekIndex}/7. Requieres ${dailyStudyNeeded.toFixed(1)} h/día de estudio.`;
    }
  }

  return {
    weekStartISO,
    weekEndISO,
    dayOfWeekIndex,
    daysRemainingIncludingToday,
    weekStudyHours,
    weekJobHours,
    weekApplications,
    expectedStudyToDate,
    expectedJobToDate,
    studyGoalHours: WEEKLY_STUDY_GOAL_HOURS,
    jobGoalHours: WEEKLY_JOB_GOAL_HOURS,
    studyRemaining,
    jobRemaining,
    dailyStudyNeeded,
    dailyJobNeeded,
    status,
    statusDetail,
  };
}

function classifyAutonomy(
  solo: number,
  guided: number
): { rate: number | null; classification: DiagnosticClassification } {
  const total = solo + guided;
  if (total === 0) {
    return { rate: null, classification: 'Sin ejercicios' };
  }
  const rate = solo / total;
  if (rate >= 0.65) {
    return { rate, classification: 'Fortaleza' };
  }
  if (rate >= 0.5) {
    return { rate, classification: 'En consolidación' };
  }
  return { rate, classification: 'Debilidad' };
}

export function calculateAreaDiagnostics(
  studySessions: StudySessionEntry[]
): AreaDiagnostic[] {
  const map = new Map<
    StudyArea,
    { hours: number; sessions: number; solo: number; guided: number }
  >();

  for (const area of STUDY_AREAS) {
    map.set(area, { hours: 0, sessions: 0, solo: 0, guided: 0 });
  }

  let grandTotalHours = 0;
  for (const entry of studySessions) {
    const bucket = map.get(entry.area);
    if (!bucket) continue;
    const h = Number(entry.studyHours) || 0;
    bucket.hours += h;
    bucket.sessions += 1;
    bucket.solo += Number(entry.soloExercises) || 0;
    bucket.guided += Number(entry.guidedExercises) || 0;
    grandTotalHours += h;
  }

  return STUDY_AREAS.map((area) => {
    const bucket = map.get(area)!;
    const { rate, classification } = classifyAutonomy(bucket.solo, bucket.guided);
    const hoursShare = grandTotalHours > 0 ? bucket.hours / grandTotalHours : 0;
    const isNeglected = grandTotalHours >= 4 && hoursShare < 0.2;

    return {
      area,
      totalHours: bucket.hours,
      sessions: bucket.sessions,
      soloExercises: bucket.solo,
      guidedExercises: bucket.guided,
      totalExercises: bucket.solo + bucket.guided,
      autonomyRate: rate,
      classification,
      hoursShare,
      isNeglected,
    };
  });
}

export function calculateCourseDiagnostics(
  studySessions: StudySessionEntry[]
): CourseDiagnostic[] {
  const map = new Map<
    string,
    {
      area: StudyArea;
      course: string;
      hours: number;
      sessions: number;
      solo: number;
      guided: number;
    }
  >();

  for (const entry of studySessions) {
    const cleanCourse = entry.course.trim() || 'Curso general';
    const key = `${entry.area}:::${cleanCourse.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.hours += Number(entry.studyHours) || 0;
      existing.sessions += 1;
      existing.solo += Number(entry.soloExercises) || 0;
      existing.guided += Number(entry.guidedExercises) || 0;
    } else {
      map.set(key, {
        area: entry.area,
        course: cleanCourse,
        hours: Number(entry.studyHours) || 0,
        sessions: 1,
        solo: Number(entry.soloExercises) || 0,
        guided: Number(entry.guidedExercises) || 0,
      });
    }
  }

  return Array.from(map.values())
    .map((item) => {
      const { rate, classification } = classifyAutonomy(item.solo, item.guided);
      return {
        area: item.area,
        course: item.course,
        totalHours: item.hours,
        sessions: item.sessions,
        soloExercises: item.solo,
        guidedExercises: item.guided,
        totalExercises: item.solo + item.guided,
        autonomyRate: rate,
        classification,
      };
    })
    .sort((a, b) => b.totalHours - a.totalHours);
}

export function buildDailySeries(
  studySessions: StudySessionEntry[],
  jobLogs: JobSearchEntry[],
  mode: 'week' | '14days',
  todayISO: string = getTodayISO()
): DailySeriesPoint[] {
  const dates: string[] = [];

  if (mode === 'week') {
    const start = getStartOfWeekISO(todayISO);
    for (let i = 0; i < 7; i++) {
      dates.push(addDaysISO(start, i));
    }
  } else {
    for (let i = 13; i >= 0; i--) {
      dates.push(addDaysISO(todayISO, -i));
    }
  }

  const byDate = new Map<
    string,
    { study: number; job: number; apps: number; solo: number; guided: number }
  >();

  const ensureDay = (date: string) => {
    let curr = byDate.get(date);
    if (!curr) {
      curr = { study: 0, job: 0, apps: 0, solo: 0, guided: 0 };
      byDate.set(date, curr);
    }
    return curr;
  };

  for (const session of studySessions) {
    const curr = ensureDay(session.date);
    curr.study += Number(session.studyHours) || 0;
    curr.solo += Number(session.soloExercises) || 0;
    curr.guided += Number(session.guidedExercises) || 0;
  }

  for (const job of jobLogs) {
    const curr = ensureDay(job.date);
    curr.job += Number(job.jobSearchHours) || 0;
    curr.apps += Number(job.jobApplications) || 0;
  }

  return dates.map((date) => {
    const totals = byDate.get(date);
    const shortWeekday = getShortWeekdayEs(date);
    return {
      date,
      label: mode === 'week' ? `${shortWeekday} ${date.slice(8)}` : formatShortDateEs(date),
      shortWeekday,
      studyHours: Number((totals?.study ?? 0).toFixed(2)),
      jobSearchHours: Number((totals?.job ?? 0).toFixed(2)),
      applications: totals?.apps ?? 0,
      soloExercises: totals?.solo ?? 0,
      guidedExercises: totals?.guided ?? 0,
    };
  });
}
