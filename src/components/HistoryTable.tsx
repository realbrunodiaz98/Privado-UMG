import React, { useMemo, useState } from 'react';
import { BookOpen, Briefcase, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  AREA_META,
  JobSearchEntry,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { formatDurationHm, formatShortDateEs } from '../utils/analytics';

interface HistoryTableProps {
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
  onEditStudy: (entry: StudySessionEntry) => void;
  onDeleteStudy: (id: string) => void;
  onEditJob: (entry: JobSearchEntry) => void;
  onDeleteJob: (id: string) => void;
  onExportCSV: () => void;
  onNewStudy: () => void;
  onNewJob: () => void;
}

export const HistoryTable: React.FC<HistoryTableProps> = ({
  studySessions,
  jobLogs,
  onEditStudy,
  onDeleteStudy,
  onEditJob,
  onDeleteJob,
  onExportCSV,
  onNewStudy,
  onNewJob,
}) => {
  const [activeTab, setActiveTab] = useState<'study' | 'job'>('study');
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<'Todas' | StudyArea>('Todas');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredStudy = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...studySessions]
      .filter((entry) => {
        if (areaFilter !== 'Todas' && entry.area !== areaFilter) return false;
        if (!q) return true;
        return (
          entry.course.toLowerCase().includes(q) ||
          entry.topics.toLowerCase().includes(q) ||
          entry.notes.toLowerCase().includes(q) ||
          entry.date.includes(q) ||
          entry.area.toLowerCase().includes(q) ||
          `#${entry.sessionNumber}`.includes(q)
        );
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.sessionNumber - a.sessionNumber ||
          b.createdAt.localeCompare(a.createdAt)
      );
  }, [studySessions, searchQuery, areaFilter]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...jobLogs]
      .filter((entry) => {
        if (!q) return true;
        return entry.notes.toLowerCase().includes(q) || entry.date.includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [jobLogs, searchQuery]);

  const studyTotals = useMemo(
    () =>
      filteredStudy.reduce(
        (acc, e) => {
          const rounds = Number(e.oralDefenseRounds) || 0;
          const qPerRound = Number(e.oralQuestionsPerRound) || 0;
          return {
            hours: acc.hours + (Number(e.studyHours) || 0),
            solo: acc.solo + (Number(e.soloExercises) || 0),
            guided: acc.guided + (Number(e.guidedExercises) || 0),
            oralRounds: acc.oralRounds + rounds,
            oralQuestions: acc.oralQuestions + rounds * qPerRound,
          };
        },
        { hours: 0, solo: 0, guided: 0, oralRounds: 0, oralQuestions: 0 }
      ),
    [filteredStudy]
  );

  const jobTotals = useMemo(
    () =>
      filteredJobs.reduce(
        (acc, e) => ({
          hours: acc.hours + (Number(e.jobSearchHours) || 0),
          apps: acc.apps + (Number(e.jobApplications) || 0),
        }),
        { hours: 0, apps: 0 }
      ),
    [filteredJobs]
  );

  const totalCountAll = studySessions.length + jobLogs.length;

  return (
    <div className="space-y-5">
      {/* Top Type Switcher + Search & Export */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveTab('study');
                setConfirmDeleteId(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'study'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              <span>Sesiones de estudio ({studySessions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('job');
                setConfirmDeleteId(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'job'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-amber-400" />
              <span>Búsqueda de empleo ({jobLogs.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'study'
                    ? 'Buscar curso, tema, nota o #sesión...'
                    : 'Buscar fecha o nota de vacante...'
                }
                aria-label="Buscar registros"
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
              />
            </div>

            <button
              type="button"
              onClick={onExportCSV}
              disabled={totalCountAll === 0}
              className="h-9 px-3.5 rounded-lg border border-slate-700 bg-[#0B1120] text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {activeTab === 'study' && (
          <div className="flex flex-wrap items-center gap-1 pt-3 border-t border-slate-800/80">
            {(['Todas', ...STUDY_AREAS] as const).map((area) => {
              const active = areaFilter === area;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => setAreaFilter(area)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {area === 'Todas' ? 'Todas las áreas' : AREA_META[area].shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary Strip */}
      {activeTab === 'study' ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-1 text-xs text-slate-400">
          <span>
            Mostrando{' '}
            <strong className="text-slate-200 font-mono-tabular">{filteredStudy.length}</strong>{' '}
            {filteredStudy.length === 1 ? 'sesión' : 'sesiones'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Estudio total:{' '}
            <strong className="text-slate-200 font-mono-tabular">
              {formatDurationHm(studyTotals.hours)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Ejercicios:{' '}
            <strong className="text-slate-200 font-mono-tabular">
              {studyTotals.solo} propios / {studyTotals.guided} con ayuda
            </strong>
          </span>
          {studyTotals.oralRounds > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Defensa oral:{' '}
                <strong className="text-sky-300 font-mono-tabular">
                  {studyTotals.oralRounds}{' '}
                  {studyTotals.oralRounds === 1 ? 'ronda' : 'rondas'}
                  {studyTotals.oralQuestions > 0
                    ? ` (${studyTotals.oralQuestions} preguntas)`
                    : ''}
                </strong>
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-1 text-xs text-slate-400">
          <span>
            Mostrando{' '}
            <strong className="text-slate-200 font-mono-tabular">{filteredJobs.length}</strong>{' '}
            {filteredJobs.length === 1 ? 'registro' : 'registros'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Horas búsqueda:{' '}
            <strong className="text-slate-200 font-mono-tabular">
              {jobTotals.hours.toFixed(1)} h
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Aplicaciones enviadas:{' '}
            <strong className="text-slate-200 font-mono-tabular">{jobTotals.apps}</strong>
          </span>
        </div>
      )}

      {/* Table Content */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        {activeTab === 'study' ? (
          filteredStudy.length === 0 ? (
            <div className="p-12 text-center">
              <h3 className="text-base font-semibold text-slate-200">
                {studySessions.length === 0
                  ? 'Aún no hay sesiones de estudio registradas'
                  : 'No se encontraron sesiones con ese filtro'}
              </h3>
              <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
                {studySessions.length === 0
                  ? 'Registra tu primera sesión de estudio para medir racha, horas por área y autonomía.'
                  : 'Prueba limpiando la búsqueda o seleccionando todas las áreas.'}
              </p>
              {studySessions.length === 0 && (
                <button
                  type="button"
                  onClick={onNewStudy}
                  className="mt-5 h-10 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Registrar sesión de estudio</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0D1526] text-xs font-medium text-slate-400">
                    <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                    <th className="py-3 px-4 whitespace-nowrap">Sesión</th>
                    <th className="py-3 px-4">Área y curso</th>
                    <th className="py-3 px-4">Temas y notas</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Horas</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Propios / Ayuda</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Defensa oral</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-sm">
                  {filteredStudy.map((entry) => {
                    const totalEx = entry.soloExercises + entry.guidedExercises;
                    const pct =
                      totalEx > 0 ? Math.round((entry.soloExercises / totalEx) * 100) : null;
                    const oralRounds = entry.oralDefenseRounds ?? 0;
                    const oralPerRound = entry.oralQuestionsPerRound ?? 0;
                    const oralTotalQ = oralRounds * oralPerRound;

                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-800/35 transition-colors align-top"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono-tabular text-slate-200 text-xs">
                            {entry.date}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {formatShortDateEs(entry.date)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap font-mono-tabular text-xs text-slate-200">
                          Sesión #{entry.sessionNumber}
                        </td>

                        <td className="py-3.5 px-4 min-w-[200px]">
                          <div className={`text-xs font-medium ${AREA_META[entry.area].textClass}`}>
                            {entry.area}
                          </div>
                          <div className="text-slate-100 font-medium mt-0.5">{entry.course}</div>
                        </td>

                        <td className="py-3.5 px-4 max-w-sm">
                          <div className="text-slate-200 text-xs leading-relaxed">
                            {entry.topics || '—'}
                          </div>
                          {entry.notes && (
                            <div className="text-xs text-slate-400 mt-1.5 leading-relaxed whitespace-pre-line">
                              Nota: {entry.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono-tabular text-slate-100">
                          {formatDurationHm(entry.studyHours)}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {totalEx === 0 && oralRounds > 0 ? (
                            <span className="font-mono-tabular text-slate-600">—</span>
                          ) : (
                            <>
                              <div className="font-mono-tabular text-slate-100">
                                {entry.soloExercises} / {entry.guidedExercises}
                              </div>
                              {pct !== null && (
                                <div
                                  className={`text-xs font-mono-tabular mt-0.5 ${
                                    pct >= 65
                                      ? 'text-emerald-400'
                                      : pct >= 50
                                      ? 'text-amber-400'
                                      : 'text-red-400'
                                  }`}
                                >
                                  {pct}% autón.
                                </div>
                              )}
                            </>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {oralRounds > 0 ? (
                            <>
                              <div className="font-mono-tabular text-sky-300">
                                {oralRounds} {oralRounds === 1 ? 'ronda' : 'rondas'}
                              </div>
                              {oralPerRound > 0 && (
                                <div className="text-xs font-mono-tabular text-slate-400 mt-0.5">
                                  {oralPerRound} preg./r · {oralTotalQ} total
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="font-mono-tabular text-slate-600">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {confirmDeleteId === entry.id ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteStudy(entry.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
                              >
                                Borrar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditStudy(entry)}
                                aria-label="Editar sesión de estudio"
                                className="p-1.5 text-slate-400 hover:text-sky-300 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                aria-label="Eliminar sesión de estudio"
                                className="p-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredJobs.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-semibold text-slate-200">
              {jobLogs.length === 0
                ? 'Aún no hay registros de búsqueda de empleo'
                : 'No se encontraron registros con esa búsqueda'}
            </h3>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              {jobLogs.length === 0
                ? 'Registra tus bloques de búsqueda de empleo remoto y postulaciones enviadas.'
                : 'Prueba con otra fecha o palabra clave.'}
            </p>
            {jobLogs.length === 0 && (
              <button
                type="button"
                onClick={onNewJob}
                className="mt-5 h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar búsqueda de empleo</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0D1526] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Horas búsqueda</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aplicaciones</th>
                  <th className="py-3 px-4">Notas y seguimiento</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filteredJobs.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-800/35 transition-colors align-top"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono-tabular text-slate-200 text-xs">
                        {entry.date}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatShortDateEs(entry.date)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono-tabular text-amber-300">
                      {entry.jobSearchHours.toFixed(2).replace(/\.00$/, '.0')} h
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono-tabular text-slate-100">
                      {entry.jobApplications}
                    </td>

                    <td className="py-3.5 px-4 max-w-md">
                      <div className="text-slate-200 text-xs leading-relaxed">
                        {entry.notes || '—'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === entry.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteJob(entry.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditJob(entry)}
                            aria-label="Editar registro de empleo"
                            className="p-1.5 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            aria-label="Eliminar registro de empleo"
                            className="p-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
