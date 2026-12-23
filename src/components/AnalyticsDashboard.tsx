import React, { useMemo, useState } from 'react';
import { Briefcase, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import {
  AREA_META,
  AreaDiagnostic,
  CourseDiagnostic,
  CourseItem,
  CourseStatus,
  PRE_MASTERS_AREAS,
  StreakMetrics,
  StudySessionEntry,
  WeeklyPlanMetrics,
} from '../types/study';
import { buildDailySeries, formatDurationHm, formatShortDateEs } from '../utils/analytics';
import { DailyHoursChart } from './DailyHoursChart';
import { PrivateExamProgressMap } from './PrivateExamProgressMap';

interface AnalyticsDashboardProps {
  studySessions: StudySessionEntry[];
  courses: CourseItem[];
  streak: StreakMetrics;
  weeklyPlan: WeeklyPlanMetrics;
  areaDiagnostics: AreaDiagnostic[];
  courseDiagnostics: CourseDiagnostic[];
  hasDemoData: boolean;
  onCycleCourseStatus: (courseId: string, nextStatus: CourseStatus) => void;
  onGoToStudyLog: () => void;
  onGoToJobLog: () => void;
  onLoadSampleData: () => void;
  onClearDemoData: () => void;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  studySessions,
  courses,
  streak,
  weeklyPlan,
  areaDiagnostics,
  courseDiagnostics,
  hasDemoData,
  onCycleCourseStatus,
  onGoToStudyLog,
  onGoToJobLog,
  onLoadSampleData,
  onClearDemoData,
}) => {
  const [chartRange, setChartRange] = useState<'14days' | 'week'>('14days');
  const [diagnosticView, setDiagnosticView] = useState<'area' | 'course'>('area');
  const [isNotesCollapsed, setIsNotesCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('privado_im_notes_card_collapsed_v1') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleNotesCard = () => {
    setIsNotesCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('privado_im_notes_card_collapsed_v1', String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const dailySeries = useMemo(
    () => buildDailySeries(studySessions, [], chartRange),
    [studySessions, chartRange]
  );

  const totals = useMemo(() => {
    const studyHours = studySessions.reduce((acc, s) => acc + (Number(s.studyHours) || 0), 0);
    const solo = studySessions.reduce((acc, s) => acc + (Number(s.soloExercises) || 0), 0);
    const guided = studySessions.reduce(
      (acc, s) => acc + (Number(s.guidedExercises) || 0),
      0
    );
    const totalEx = solo + guided;
    const autonomyPct = totalEx > 0 ? Math.round((solo / totalEx) * 100) : null;
    return { studyHours, solo, guided, totalEx, autonomyPct };
  }, [studySessions]);

  const courseProgressSummary = useMemo(() => {
    const totalCourses = courses.length;
    const totalClosed = courses.filter((c) => c.status === 'Cerrado').length;
    const closedPct = totalCourses > 0 ? Math.round((totalClosed / totalCourses) * 100) : 0;

    const preMastersCourses = courses.filter((c) => PRE_MASTERS_AREAS.includes(c.area));
    const preMastersTotal = preMastersCourses.length;
    const preMastersClosed = preMastersCourses.filter((c) => c.status === 'Cerrado').length;
    const preMastersRemaining = Math.max(0, preMastersTotal - preMastersClosed);

    return {
      totalCourses,
      totalClosed,
      closedPct,
      preMastersTotal,
      preMastersClosed,
      preMastersRemaining,
    };
  }, [courses]);

  const recentStudyNotes = useMemo(() => {
    return [...studySessions]
      .filter((s) => s.notes.trim().length > 0)
      .sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber)
      .slice(0, 6);
  }, [studySessions]);

  const strengthsCount = areaDiagnostics.filter(
    (a) => a.classification === 'Fortaleza'
  ).length;
  const bottlenecksCount = areaDiagnostics.filter(
    (a) => a.classification === 'Debilidad'
  ).length;

  const isEmpty = studySessions.length === 0;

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
              Registra tus sesiones diarias de estudio para activar tu racha, medir tu constancia
              real y detectar fortalezas o cuellos de botella mientras cierras tus cursos.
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
            Estás visualizando una semana de ejemplo precargada. Puedes limpiarla cuando
            inicies tus sesiones reales.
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

      {/* Primary Focal Anchor: Mapa de Progreso del Privado */}
      <PrivateExamProgressMap
        courses={courses}
        studySessions={studySessions}
        onCycleCourseStatus={onCycleCourseStatus}
      />

      {/* 4-Column Study KPI Strip */}
      <section
        aria-label="Indicadores principales de estudio"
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
          <div className="text-xs font-medium text-slate-400">Avance general del Privado</div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold font-mono-tabular text-slate-100">
              {courseProgressSummary.totalClosed} / {courseProgressSummary.totalCourses}
            </span>
            <span className="text-sm text-slate-400">cursos</span>
            <span className="text-xs font-mono-tabular font-semibold text-sky-400">
              ({courseProgressSummary.closedPct}%)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {courseProgressSummary.preMastersRemaining > 0 ? (
              <>
                Faltan{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {courseProgressSummary.preMastersRemaining}
                </strong>{' '}
                de{' '}
                <span className="font-mono-tabular">
                  {courseProgressSummary.preMastersTotal}
                </span>{' '}
                antes del 11 ene
              </>
            ) : (
              <span className="text-emerald-400">
                Meta previa al 11 ene completada ({courseProgressSummary.preMastersClosed}/
                {courseProgressSummary.preMastersTotal})
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">Horas acumuladas de estudio</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono-tabular text-slate-100">
              {formatDurationHm(totals.studyHours)}
            </span>
            <span className="text-xs font-mono-tabular text-slate-500">
              ({totals.studyHours.toFixed(1)} h)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono-tabular">
            {streak.totalStudyDays} días activos · {studySessions.length}{' '}
            {studySessions.length === 1 ? 'sesión' : 'sesiones'}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-400">Autonomía en ejercicios</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-bold font-mono-tabular ${
                totals.autonomyPct === null
                  ? 'text-slate-400'
                  : totals.autonomyPct >= 65
                  ? 'text-emerald-400'
                  : totals.autonomyPct >= 50
                  ? 'text-amber-400'
                  : 'text-red-400'
              }`}
            >
              {totals.autonomyPct !== null ? `${totals.autonomyPct}%` : '—'}
            </span>
            <span className="text-sm text-slate-400">por cuenta propia</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono-tabular">
            {totals.solo} propios · {totals.guided} con libro o IA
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
                  Horas efectivas de estudio por día
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Constancia diaria · Semana actual: {formatShortDateEs(weeklyPlan.weekStartISO)}{' '}
                  – {formatShortDateEs(weeklyPlan.weekEndISO)}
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

          <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-slate-400">Promedio diario (últimos 7 días)</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-semibold font-mono-tabular text-slate-100">
                  {formatDurationHm(weeklyPlan.last7DaysAvgHours)}
                </span>
                <span className="text-xs font-mono-tabular text-slate-500">
                  ({weeklyPlan.last7DaysAvgHours.toFixed(1)} h/día)
                </span>
              </div>
            </div>

            <div className="sm:border-l sm:border-slate-800/80 sm:pl-4">
              <div className="text-xs text-slate-400">Total de horas esta semana</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-semibold font-mono-tabular text-sky-300">
                  {formatDurationHm(weeklyPlan.weekStudyHours)}
                </span>
                <span className="text-xs font-mono-tabular text-slate-500">
                  ({weeklyPlan.weekStudyHours.toFixed(1)} h)
                </span>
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
              Avance de cursos y tiempo invertido por bloque de estudio.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {areaDiagnostics.map((item) => {
              const areaCourseList = courses.filter((c) => c.area === item.area);
              const totalCount = areaCourseList.length;
              const closedCount = areaCourseList.filter((c) => c.status === 'Cerrado').length;
              const inProgressCount = areaCourseList.filter(
                (c) => c.status === 'En progreso'
              ).length;
              const closedWidthPct = totalCount > 0 ? (closedCount / totalCount) * 100 : 0;
              const inProgressWidthPct =
                totalCount > 0 ? (inProgressCount / totalCount) * 100 : 0;

              return (
                <div key={item.area}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-100 truncate">{item.area}</span>
                    <span className="font-mono-tabular text-xs text-slate-300 whitespace-nowrap shrink-0">
                      {formatDurationHm(item.totalHours)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-400 font-mono-tabular">
                    <span>
                      <strong className="text-slate-200 font-medium">
                        {closedCount}/{totalCount} cerrados
                      </strong>
                      {inProgressCount > 0 && (
                        <>
                          {' · '}
                          <span className={AREA_META[item.area].textClass}>
                            {inProgressCount} en progreso
                          </span>
                        </>
                      )}
                    </span>
                    <span className="text-slate-500">{Math.round(closedWidthPct)}%</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-[#0B1120] overflow-hidden flex">
                    {closedWidthPct > 0 && (
                      <div
                        className={`h-full ${AREA_META[item.area].barClass} transition-all duration-200`}
                        style={{ width: `${closedWidthPct}%` }}
                      />
                    )}
                    {inProgressWidthPct > 0 && (
                      <div
                        className={`h-full ${AREA_META[item.area].inProgressBarClass} transition-all duration-200`}
                        style={{ width: `${inProgressWidthPct}%` }}
                      />
                    )}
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
                      {formatDurationHm(course.totalHours)}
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
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-slate-100">
                  Notas y obstáculos de estudio
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500">
                  ({recentStudyNotes.length})
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isNotesCollapsed
                  ? recentStudyNotes.length === 0
                    ? 'Sin notas recientes registradas.'
                    : `${recentStudyNotes.length} ${
                        recentStudyNotes.length === 1 ? 'nota reciente oculta' : 'notas recientes ocultas'
                      } · Haz clic en expandir para revisarlas.`
                  : 'Bloqueos conceptuales o de enfoque detectados en tus sesiones recientes.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleNotesCard}
              aria-expanded={!isNotesCollapsed}
              aria-label={
                isNotesCollapsed
                  ? 'Expandir notas y obstáculos de estudio'
                  : 'Minimizar notas y obstáculos de estudio'
              }
              className="h-8 px-2.5 rounded-lg border border-slate-800 bg-[#0B1120] hover:bg-slate-800/80 text-xs font-medium text-slate-300 hover:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isNotesCollapsed ? 'Expandir' : 'Minimizar'}</span>
              {isNotesCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {!isNotesCollapsed && (
            <>
              {recentStudyNotes.length === 0 ? (
                <p className="text-sm text-slate-500 mt-5 pt-4 border-t border-slate-800/80">
                  Cuando anotes obstáculos o temas que debes reforzar en tus sesiones de estudio,
                  aparecerán aquí.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-800/80 max-h-[28rem] overflow-y-auto pr-1">
                  {recentStudyNotes.map((item) => (
                    <div key={item.id} className="py-3.5 first:pt-2 last:pb-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                        <span className="font-mono-tabular text-slate-300">
                          {formatShortDateEs(item.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={AREA_META[item.area].textClass}>
                          {AREA_META[item.area].shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">Sesión #{item.sessionNumber}</span>
                      </div>
                      <p className="text-sm text-slate-200 mt-1 leading-relaxed whitespace-pre-line">
                        {item.notes}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Secondary Quiet Action: Job Search */}
      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onGoToJobLog}
          className="h-9 px-3.5 rounded-lg border border-slate-800 bg-transparent hover:bg-slate-800/60 text-xs font-medium text-slate-400 hover:text-slate-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Ir a búsqueda de empleo</span>
        </button>
      </div>
    </div>
  );
};
