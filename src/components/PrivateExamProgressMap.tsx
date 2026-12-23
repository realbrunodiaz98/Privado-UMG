import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, Clock } from 'lucide-react';
import {
  AREA_META,
  COURSE_STATUS_ORDER,
  CourseItem,
  CourseStatus,
  MILESTONE_MASTERS_START_ISO,
  MILESTONE_PRIVATE_EXAM_ISO,
  PRE_MASTERS_AREAS,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { daysUntilISO, formatDurationHm } from '../utils/analytics';

interface PrivateExamProgressMapProps {
  courses: CourseItem[];
  studySessions: StudySessionEntry[];
  onCycleCourseStatus: (courseId: string, nextStatus: CourseStatus) => void;
}

function getNextStatus(current: CourseStatus): CourseStatus {
  const idx = COURSE_STATUS_ORDER.indexOf(current);
  return COURSE_STATUS_ORDER[(idx + 1) % COURSE_STATUS_ORDER.length];
}

function formatCountdownLabel(days: number): string {
  if (days > 1) return `Faltan ${days} días`;
  if (days === 1) return 'Falta 1 día';
  if (days === 0) return 'Es hoy';
  const abs = Math.abs(days);
  return abs === 1 ? 'Hace 1 día' : `Hace ${abs} días`;
}

export const PrivateExamProgressMap: React.FC<PrivateExamProgressMapProps> = ({
  courses,
  studySessions,
  onCycleCourseStatus,
}) => {
  const [expandedArea, setExpandedArea] = useState<StudyArea | null>(null);

  const areaStats = useMemo(() => {
    return STUDY_AREAS.map((area) => {
      const list = courses.filter((c) => c.area === area);
      const closed = list.filter((c) => c.status === 'Cerrado').length;
      const inProgress = list.filter((c) => c.status === 'En progreso').length;
      const pending = list.length - closed - inProgress;
      return {
        area,
        courses: list,
        total: list.length,
        closed,
        inProgress,
        pending,
      };
    });
  }, [courses]);

  const hoursByCourseKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of studySessions) {
      const key = `${s.area}:::${s.course.trim().toLowerCase()}`;
      map.set(key, (map.get(key) ?? 0) + (Number(s.studyHours) || 0));
    }
    return map;
  }, [studySessions]);

  const totalCourses = courses.length;
  const totalClosed = courses.filter((c) => c.status === 'Cerrado').length;
  const totalInProgress = courses.filter((c) => c.status === 'En progreso').length;
  const totalPending = Math.max(0, totalCourses - totalClosed - totalInProgress);
  const closedPct = totalCourses > 0 ? Math.round((totalClosed / totalCourses) * 100) : 0;

  const preMastersCourses = courses.filter((c) => PRE_MASTERS_AREAS.includes(c.area));
  const preMastersClosed = preMastersCourses.filter((c) => c.status === 'Cerrado').length;
  const preMastersTotal = preMastersCourses.length;

  const fabricationCourses = courses.filter((c) => c.area === 'Procesos de Fabricación');
  const fabricationClosed = fabricationCourses.filter((c) => c.status === 'Cerrado').length;
  const fabricationTotal = fabricationCourses.length;

  const daysToMasters = daysUntilISO(MILESTONE_MASTERS_START_ISO);
  const daysToExam = daysUntilISO(MILESTONE_PRIVATE_EXAM_ISO);

  const activeAreaBucket = expandedArea
    ? areaStats.find((a) => a.area === expandedArea) ?? null
    : null;

  return (
    <section
      aria-label="Mapa de Progreso del Privado"
      className="bg-[#111827] border border-slate-800 rounded-xl p-6"
    >
      {/* Header & Global Counter */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Mapa de Progreso del Privado
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span className="font-mono-tabular text-slate-100 font-medium">
              {totalClosed} / {totalCourses} cursos cerrados
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-sky-300 font-medium">{closedPct}%</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-amber-300">
              {totalInProgress} en progreso
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-slate-400">
              {totalPending} pendientes
            </span>
          </div>
        </div>

        <div className="text-3xl font-bold font-mono-tabular text-slate-100">
          {closedPct}%
        </div>
      </div>

      {/* Global 3-Color Segmented Progress Bar */}
      <div className="mt-4">
        <div
          role="progressbar"
          aria-valuenow={closedPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Avance global de cursos del examen privado"
          className="h-3 w-full rounded-full bg-[#0B1120] overflow-hidden flex"
        >
          {totalCourses > 0 &&
            areaStats.map((bucket) => {
              const closedWidth = (bucket.closed / totalCourses) * 100;
              const inProgressWidth = (bucket.inProgress / totalCourses) * 100;
              return (
                <React.Fragment key={bucket.area}>
                  {closedWidth > 0 && (
                    <div
                      title={`${bucket.area}: ${bucket.closed} cerrados`}
                      className={`h-full ${AREA_META[bucket.area].barClass} transition-all duration-200`}
                      style={{ width: `${closedWidth}%` }}
                    />
                  )}
                  {inProgressWidth > 0 && (
                    <div
                      title={`${bucket.area}: ${bucket.inProgress} en progreso`}
                      className={`h-full ${AREA_META[bucket.area].inProgressBarClass} transition-all duration-200`}
                      style={{ width: `${inProgressWidth}%` }}
                    />
                  )}
                </React.Fragment>
              );
            })}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {areaStats.map((bucket) => (
              <span key={bucket.area} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-sm shrink-0 ${AREA_META[bucket.area].barClass}`}
                />
                <span className="text-slate-300">{bucket.area}</span>
                <span className="font-mono-tabular text-slate-500">
                  ({bucket.closed}/{bucket.total})
                </span>
              </span>
            ))}
          </div>
          <span className="text-slate-500">
            Color sólido: cerrado · Tono suave: en progreso
          </span>
        </div>
      </div>

      {/* Compact 2-Milestone Timeline */}
      <div className="mt-5 pt-5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-xs font-medium text-slate-200">
              Inicio de Maestría{' '}
              <span className="text-slate-500 font-normal">· 11 ene 2027</span>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-amber-300 whitespace-nowrap shrink-0">
              {formatCountdownLabel(daysToMasters)}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-400">
            <span>Meta: cerrar Conversión de Energía y Diseño Mecánico</span>
            <span className="font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
              {preMastersClosed}/{preMastersTotal} cerrados
            </span>
          </div>
        </div>

        <div className="space-y-1 md:border-l md:border-slate-800/80 md:pl-5">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-xs font-medium text-slate-200">
              Evaluación Privada (objetivo){' '}
              <span className="text-slate-500 font-normal">· 30 ene 2027</span>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-sky-300 whitespace-nowrap shrink-0">
              {formatCountdownLabel(daysToExam)}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-400">
            <span>Meta: cerrar Procesos de Fabricación + simulacros</span>
            <span className="font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
              {fabricationClosed}/{fabricationTotal} en Fabricación
            </span>
          </div>
        </div>
      </div>

      {/* Interactive 3-Area Tabs / Accordion Trigger */}
      <div className="mt-5 pt-5 border-t border-slate-800/80">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {areaStats.map((bucket) => {
            const isOpen = expandedArea === bucket.area;
            return (
              <button
                key={bucket.area}
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setExpandedArea((prev) => (prev === bucket.area ? null : bucket.area))
                }
                className={`text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                  isOpen
                    ? `bg-slate-800/80 ${AREA_META[bucket.area].borderAccentClass} text-slate-100`
                    : 'bg-[#0B1120] border-slate-800/90 text-slate-300 hover:border-slate-700 hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-sm shrink-0 ${AREA_META[bucket.area].barClass}`}
                    />
                    <span className="text-sm font-medium truncate">{bucket.area}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-slate-200' : ''
                    }`}
                  />
                </div>
                <div className="mt-1.5 text-xs font-mono-tabular text-slate-400 flex items-center gap-1.5">
                  <span className="text-slate-200">
                    {bucket.closed}/{bucket.total} cerrados
                  </span>
                  {bucket.inProgress > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={AREA_META[bucket.area].textClass}>
                        {bucket.inProgress} en progreso
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {!activeAreaBucket && (
          <p className="mt-2.5 text-xs text-slate-500">
            Haz clic en cualquiera de las 3 áreas para ver sus cursos y actualizar su estado con 1 clic.
          </p>
        )}

        {/* Expanded Course Checklist for Selected Area */}
        {activeAreaBucket && (
          <div className="mt-4 pt-4 border-t border-slate-800/80">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <div className="text-xs text-slate-400">
                <span className={`font-semibold ${AREA_META[activeAreaBucket.area].textClass}`}>
                  {activeAreaBucket.area}
                </span>
                <span aria-hidden="true" className="mx-1.5">
                  ·
                </span>
                <span>
                  1 clic cambia estado: Pendiente → En progreso → Cerrado (Hoja Maestra + oral)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpandedArea(null)}
                className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Contraer
              </button>
            </div>

            {activeAreaBucket.courses.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No hay cursos enlistados en esta área. Puedes agregarlos o restaurar los sugeridos desde Registro de Estudio.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {activeAreaBucket.courses.map((course, idx) => {
                  const loggedHours =
                    hoursByCourseKey.get(
                      `${course.area}:::${course.name.trim().toLowerCase()}`
                    ) ?? 0;
                  const nextStatus = getNextStatus(course.status);

                  return (
                    <div
                      key={course.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-baseline gap-2.5">
                        <span className="font-mono-tabular text-xs text-slate-500 shrink-0 w-6">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`text-sm ${
                              course.status === 'Cerrado'
                                ? 'text-slate-200 font-medium'
                                : 'text-slate-100'
                            }`}
                          >
                            {course.name}
                          </span>
                          {loggedHours > 0 && (
                            <span className="ml-2 text-xs font-mono-tabular text-slate-500 whitespace-nowrap">
                              {formatDurationHm(loggedHours)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onCycleCourseStatus(course.id, nextStatus)}
                        title={`Cambiar a ${nextStatus}`}
                        className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          course.status === 'Cerrado'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : course.status === 'En progreso'
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                            : 'border-slate-700/90 bg-[#0B1120] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                        }`}
                      >
                        {course.status === 'Cerrado' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : course.status === 'En progreso' ? (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{course.status}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
