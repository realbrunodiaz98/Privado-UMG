import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  AREA_META,
  AreaDiagnostic,
  CourseDiagnostic,
  JobSearchEntry,
  PlanStatusLevel,
  StreakMetrics,
  StudySessionEntry,
  WeeklyPlanMetrics,
} from '../types/study';
import { buildDailySeries, formatShortDateEs } from '../utils/analytics';
import { DailyHoursChart } from './DailyHoursChart';

interface AnalyticsDashboardProps {
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
  streak: StreakMetrics;
  weeklyPlan: WeeklyPlanMetrics;
  areaDiagnostics: AreaDiagnostic[];
  courseDiagnostics: CourseDiagnostic[];
  hasDemoData: boolean;
  onGoToStudyLog: () => void;
  onLoadSampleData: () => void;
  onClearDemoData: () => void;
}

function getPlanStatusColor(status: PlanStatusLevel): string {
  switch (status) {
    case 'Adelantado':
      return 'text-emerald-400';
    case 'A tiempo':
      return 'text-amber-400';
    case 'Atrasado':
      return 'text-red-400';
    default:
      return 'text-slate-400';
  }
}

interface CombinedNoteItem {
  id: string;
  date: string;
  label: string;
  labelClass: string;
  meta: string;
  notes: string;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  studySessions,
  jobLogs,
  streak,
  weeklyPlan,
  areaDiagnostics,
  courseDiagnostics,
  hasDemoData,
  onGoToStudyLog,
  onLoadSampleData,
  onClearDemoData,
}) => {
  const [chartRange, setChartRange] = useState<'14days' | 'week'>('14days');
  const [diagnosticView, setDiagnosticView] = useState<'area' | 'course'>('area');

  const dailySeries = useMemo(
    () => buildDailySeries(studySessions, jobLogs, chartRange),
    [studySessions, jobLogs, chartRange]
  );

  const totals = useMemo(() => {
    const studyHours = studySessions.reduce((acc, s) => acc + (Number(s.studyHours) || 0), 0);
    const jobHours = jobLogs.reduce((acc, j) => acc + (Number(j.jobSearchHours) || 0), 0);
    const applications = jobLogs.reduce((acc, j) => acc + (Number(j.jobApplications) || 0), 0);
    return { studyHours, jobHours, applications };
  }, [studySessions, jobLogs]);

  const recentNotes = useMemo<CombinedNoteItem[]>(() => {
    const studyNotes: CombinedNoteItem[] = studySessions
      .filter((s) => s.notes.trim().length > 0)
      .map((s) => ({
        id: s.id,
        date: s.date,
        label: AREA_META[s.area].shortLabel,
        labelClass: AREA_META[s.area].textClass,
        meta: `Sesión #${s.sessionNumber}`,
        notes: s.notes,
      }));

    const jobNotes: CombinedNoteItem[] = jobLogs
      .filter((j) => j.notes.trim().length > 0)
      .map((j) => ({
        id: j.id,
        date: j.date,
        label: 'Empleo remoto',
        labelClass: 'text-amber-400',
        meta: `${j.jobApplications} apl.`,
        notes: j.notes,
      }));

    return [...studyNotes, ...jobNotes]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [studySessions, jobLogs]);

  const studyGoalPct = Math.min(
    100,
    Math.round((weeklyPlan.weekStudyHours / weeklyPlan.studyGoalHours) * 100)
  );
  const jobGoalPct = Math.min(
    100,
    Math.round((weeklyPlan.weekJobHours / weeklyPlan.jobGoalHours) * 100)
  );
  const expectedStudyPct = Math.min(
    100,
    Math.round((weeklyPlan.expectedStudyToDate / weeklyPlan.studyGoalHours) * 100)
  );
  const expectedJobPct = Math.min(
    100,
    Math.round((weeklyPlan.expectedJobToDate / weeklyPlan.jobGoalHours) * 100)
  );

  const strengthsCount = areaDiagnostics.filter(
    (a) => a.classification === 'Fortaleza'
  ).length;
  const bottlenecksCount = areaDiagnostics.filter(
    (a) => a.classification === 'Debilidad'
  ).length;

  const isEmpty = studySessions.length === 0 && jobLogs.length === 0;

  return (
    <div className="space-y-6">
      {/* Empty State or Demo Notice */}
      {isEmpty && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-slate-100">
              Inicia tu bitácora del examen privado de Ingeniería Mecánica
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Registra tus sesiones diarias de estudio (sesión 1, 2 o 3) y tus bloques de
              búsqueda de empleo remoto por separado para activar tu racha, ritmo semanal
              (24 h estudio / 10 h empleo) y detector de cuellos de botella.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="h-10 px-4 rounded-lg border border-slate-700 bg-[#0B1120] hover:bg-slate-800 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cargar semana de ejemplo
            </button>
            <button
              type="button"
              onClick={onGoToStudyLog}
              className="h-10 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar sesión #1</span>
            </button>
          </div>
        </div>
      )}

      {hasDemoData && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <span>
            Estás visualizando una semana de ejemplo con sesiones separadas de estudio y empleo.
            Puedes limpiarla cuando inicies tus registros reales.
          </span>
          <button
            type="button"
            onClick={onClearDemoData}
            className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300 font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpiar datos de ejemplo</span>
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Indicadores principales"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">Racha de estudio</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono-tabular text-slate-100">
              {streak.currentStreak}
            </span>
            <span className="text-sm text-slate-400">
              {streak.currentStreak === 1 ? 'día seguido' : 'días seguidos'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span>
              Mejor racha:{' '}
              <strong className="text-slate-200 font-mono-tabular">{streak.bestStreak} d</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className={streak.studiedToday ? 'text-emerald-400' : 'text-amber-400'}>
              {streak.studiedToday ? 'Hoy completado' : 'Pendiente hoy'}
            </span>
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">
            Estado del plan semanal (Día {weeklyPlan.dayOfWeekIndex}/7)
          </div>
          <div
            className={`mt-2 text-2xl font-bold font-display ${getPlanStatusColor(
              weeklyPlan.status
            )}`}
          >
            {weeklyPlan.status}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono-tabular">
            {weeklyPlan.weekStudyHours.toFixed(1)}/24 h estudio ·{' '}
            {weeklyPlan.weekJobHours.toFixed(1)}/10 h empleo
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">Horas acumuladas de estudio</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono-tabular text-slate-100">
              {totals.studyHours.toFixed(1)}
            </span>
            <span className="text-sm text-slate-400">horas totales</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono-tabular">
            {streak.totalStudyDays} días activos · {studySessions.length}{' '}
            {studySessions.length === 1 ? 'sesión' : 'sesiones'}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">
            Aplicaciones enviadas esta semana
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono-tabular text-slate-100">
              {weeklyPlan.weekApplications}
            </span>
            <span className="text-sm text-slate-400">postulaciones</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono-tabular">
            Total histórico: {totals.applications} · {totals.jobHours.toFixed(1)} h búsqueda
          </div>
        </div>
      </section>

      {/* Main Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Horas estudiadas y búsqueda de empleo por día
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Semana actual: {formatShortDateEs(weeklyPlan.weekStartISO)} –{' '}
                  {formatShortDateEs(weeklyPlan.weekEndISO)}
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartRange('14days')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartRange === '14days'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  14 días
                </button>
                <button
                  type="button"
                  onClick={() => setChartRange('week')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartRange === 'week'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Esta semana
                </button>
              </div>
            </div>

            <DailyHoursChart series={dailySeries} />
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800/80 space-y-4">
            <div className="text-xs text-slate-300 leading-relaxed">
              {weeklyPlan.statusDetail}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex items-baseline justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">Meta estudio semanal</span>
                  <span className="font-mono-tabular text-slate-200">
                    {weeklyPlan.weekStudyHours.toFixed(1)} / {weeklyPlan.studyGoalHours} h (
                    {studyGoalPct}%)
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-[#0B1120] overflow-visible">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all duration-200"
                    style={{ width: `${studyGoalPct}%` }}
                  />
                  <div
                    title={`Ritmo esperado hoy: ${weeklyPlan.expectedStudyToDate.toFixed(1)} h`}
                    className="absolute -top-1 h-4 w-0.5 bg-slate-300/80"
                    style={{ left: `${expectedStudyPct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-xs text-slate-500 font-mono-tabular">
                  Esperado al día {weeklyPlan.dayOfWeekIndex}:{' '}
                  {weeklyPlan.expectedStudyToDate.toFixed(1)} h
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">Meta búsqueda empleo</span>
                  <span className="font-mono-tabular text-slate-200">
                    {weeklyPlan.weekJobHours.toFixed(1)} / {weeklyPlan.jobGoalHours} h (
                    {jobGoalPct}%)
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-[#0B1120] overflow-visible">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${jobGoalPct}%` }}
                  />
                  <div
                    title={`Ritmo esperado hoy: ${weeklyPlan.expectedJobToDate.toFixed(1)} h`}
                    className="absolute -top-1 h-4 w-0.5 bg-slate-300/80"
                    style={{ left: `${expectedJobPct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-xs text-slate-500 font-mono-tabular">
                  Esperado al día {weeklyPlan.dayOfWeekIndex}:{' '}
                  {weeklyPlan.expectedJobToDate.toFixed(1)} h
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-6 flex flex-col">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Horas acumuladas por área y curso
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Verifica el equilibrio entre las tres áreas obligatorias del privado.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {areaDiagnostics.map((item) => {
              const pct = Math.round(item.hoursShare * 100);
              return (
                <div key={item.area}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-medium text-slate-200 truncate">{item.area}</span>
                      {item.isNeglected && (
                        <span className="text-xs text-amber-400 whitespace-nowrap shrink-0">
                          · Área descuidada
                        </span>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-200 whitespace-nowrap shrink-0">
                      {item.totalHours.toFixed(1)} h ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-[#0B1120] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${AREA_META[item.area].barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800/80 flex-1">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-300">
                Desglose por curso específico
              </h3>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {courseDiagnostics.length}{' '}
                {courseDiagnostics.length === 1 ? 'curso' : 'cursos'}
              </span>
            </div>

            {courseDiagnostics.length === 0 ? (
              <p className="text-xs text-slate-500">
                Los cursos específicos que registres aparecerán ordenados por horas acumuladas.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto pr-1">
                {courseDiagnostics.map((course) => (
                  <div
                    key={`${course.area}-${course.course}`}
                    className="py-2.5 flex items-baseline justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 font-medium truncate">
                        {course.course}
                      </div>
                      <div className="text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span className={AREA_META[course.area].textClass}>
                          {AREA_META[course.area].shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {course.sessions} {course.sessions === 1 ? 'sesión' : 'sesiones'}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono-tabular text-slate-100 font-medium whitespace-nowrap shrink-0">
                      {course.totalHours.toFixed(1)} h
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Diagnostics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Detector de Fortalezas y Debilidades
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Compara ejercicios por cuenta propia vs. resueltos con libro o IA.{' '}
                {studySessions.length > 0 && (
                  <span className="font-mono-tabular text-slate-300">
                    {strengthsCount} fortalezas · {bottlenecksCount} cuellos de botella
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setDiagnosticView('area')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  diagnosticView === 'area'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Por área
              </button>
              <button
                type="button"
                onClick={() => setDiagnosticView('course')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  diagnosticView === 'course'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Por curso
              </button>
            </div>
          </div>

          {diagnosticView === 'area' ? (
            <div className="divide-y divide-slate-800/80">
              {areaDiagnostics.map((item) => {
                const autonomyPct =
                  item.autonomyRate !== null ? Math.round(item.autonomyRate * 100) : null;
                const guidedPct = autonomyPct !== null ? 100 - autonomyPct : 0;

                return (
                  <div key={item.area} className="py-4 first:pt-1 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100">{item.area}</span>
                      <span
                        className={`text-xs font-medium ${
                          item.classification === 'Fortaleza'
                            ? 'text-emerald-400'
                            : item.classification === 'Debilidad'
                            ? 'text-red-400'
                            : item.classification === 'En consolidación'
                            ? 'text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {item.classification === 'Debilidad'
                          ? 'Cuello de botella — repasar teoría'
                          : item.classification === 'Fortaleza'
                          ? 'Fortaleza — alta autonomía'
                          : item.classification}
                      </span>
                    </div>

                    {autonomyPct !== null ? (
                      <>
                        <div className="mt-2 h-2 w-full rounded-full bg-[#0B1120] overflow-hidden flex">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${autonomyPct}%` }}
                          />
                          <div
                            className="h-full bg-red-500/80"
                            style={{ width: `${guidedPct}%` }}
                          />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono-tabular">
                            {item.soloExercises} por cuenta propia · {item.guidedExercises} con
                            libro/IA
                          </span>
                          <span className="font-mono-tabular text-slate-200">
                            {autonomyPct}% autonomía
                          </span>
                        </div>
                        {item.classification === 'Debilidad' && (
                          <p className="mt-1.5 text-xs text-red-300/90">
                            Acción sugerida: dedica la próxima sesión a repasar fundamentos
                            teóricos y formulario sin ver soluciones paso a paso.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-500">
                        Aún no hay ejercicios registrados en esta área.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : courseDiagnostics.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Registra ejercicios por curso para diagnosticar fortalezas y cuellos de botella
              específicos.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto pr-1">
              {courseDiagnostics.map((course) => {
                const autonomyPct =
                  course.autonomyRate !== null ? Math.round(course.autonomyRate * 100) : null;
                const guidedPct = autonomyPct !== null ? 100 - autonomyPct : 0;

                return (
                  <div
                    key={`${course.area}-${course.course}`}
                    className="py-3.5 first:pt-1 last:pb-0"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-sm font-medium text-slate-100">
                          {course.course}
                        </span>
                        <span className="text-xs text-slate-500 ml-2">
                          {AREA_META[course.area].shortLabel}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          course.classification === 'Fortaleza'
                            ? 'text-emerald-400'
                            : course.classification === 'Debilidad'
                            ? 'text-red-400'
                            : course.classification === 'En consolidación'
                            ? 'text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {course.classification === 'Debilidad'
                          ? 'Cuello de botella'
                          : course.classification}
                      </span>
                    </div>

                    {autonomyPct !== null ? (
                      <>
                        <div className="mt-2 h-1.5 w-full rounded-full bg-[#0B1120] overflow-hidden flex">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${autonomyPct}%` }}
                          />
                          <div
                            className="h-full bg-red-500/80"
                            style={{ width: `${guidedPct}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400 font-mono-tabular">
                          <span>
                            {course.soloExercises} propios · {course.guidedExercises} con ayuda
                          </span>
                          <span className="text-slate-200">{autonomyPct}% autonomía</span>
                        </div>
                      </>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">Sin ejercicios registrados.</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-100">
            Notas y obstáculos recientes
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Bloqueos técnicos de estudio y seguimiento reciente de vacantes remotas.
          </p>

          {recentNotes.length === 0 ? (
            <p className="text-sm text-slate-500 mt-5 pt-4 border-t border-slate-800/80">
              Cuando anotes obstáculos de estudio o avances en vacantes remotas, aparecerán
              aquí.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-800/80">
              {recentNotes.map((item) => (
                <div key={item.id} className="py-3.5 first:pt-2 last:pb-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                    <span className="font-mono-tabular text-slate-300">
                      {formatShortDateEs(item.date)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={item.labelClass}>{item.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{item.meta}</span>
                  </div>
                  <p className="text-sm text-slate-200 mt-1 leading-relaxed">{item.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
