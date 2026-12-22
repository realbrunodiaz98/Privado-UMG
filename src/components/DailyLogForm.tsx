import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, BookOpen, Check, ChevronDown, Pencil, Plus, RotateCcw } from 'lucide-react';
import {
  AREA_META,
  JobSearchEntry,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
  WeeklyPlanMetrics,
} from '../types/study';
import {
  formatFullDateEs,
  formatShortDateEs,
  getNextSessionNumberForDate,
  getTodayISO,
} from '../utils/analytics';
import { CustomCoursesMap, getMergedCoursesForArea } from '../utils/storage';

export type LogFormMode = 'study' | 'job';

interface DailyLogFormProps {
  mode: LogFormMode;
  onModeChange: (mode: LogFormMode) => void;
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
  customCourses: CustomCoursesMap;
  weeklyPlan: WeeklyPlanMetrics;
  editingStudy: StudySessionEntry | null;
  editingJob: JobSearchEntry | null;
  onSaveStudy: (
    entry: Omit<StudySessionEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => void;
  onSaveJob: (
    entry: Omit<JobSearchEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => void;
  onCancelEdit: () => void;
  onSelectEditStudy: (entry: StudySessionEntry) => void;
  onSelectEditJob: (entry: JobSearchEntry) => void;
  onAddCustomCourse: (area: StudyArea, courseName: string) => void;
}

interface StudyFormState {
  date: string;
  sessionNumber: string;
  area: StudyArea;
  course: string;
  topics: string;
  studyHours: string;
  soloExercises: string;
  guidedExercises: string;
  notes: string;
}

interface JobFormState {
  date: string;
  jobSearchHours: string;
  jobApplications: string;
  notes: string;
}

function buildInitialStudyState(
  studySessions: StudySessionEntry[],
  entry?: StudySessionEntry | null,
  dateOverride?: string
): StudyFormState {
  if (entry) {
    return {
      date: entry.date,
      sessionNumber: String(entry.sessionNumber || 1),
      area: entry.area,
      course: entry.course,
      topics: entry.topics,
      studyHours: String(entry.studyHours),
      soloExercises: String(entry.soloExercises),
      guidedExercises: String(entry.guidedExercises),
      notes: entry.notes,
    };
  }
  const targetDate = dateOverride ?? getTodayISO();
  const nextSession = getNextSessionNumberForDate(studySessions, targetDate);
  return {
    date: targetDate,
    sessionNumber: String(nextSession),
    area: 'Diseño Mecánico',
    course: '',
    topics: '',
    studyHours: '2.5',
    soloExercises: '0',
    guidedExercises: '0',
    notes: '',
  };
}

function buildInitialJobState(entry?: JobSearchEntry | null): JobFormState {
  if (entry) {
    return {
      date: entry.date,
      jobSearchHours: String(entry.jobSearchHours),
      jobApplications: String(entry.jobApplications),
      notes: entry.notes,
    };
  }
  return {
    date: getTodayISO(),
    jobSearchHours: '1.5',
    jobApplications: '0',
    notes: '',
  };
}

export const DailyLogForm: React.FC<DailyLogFormProps> = ({
  mode,
  onModeChange,
  studySessions,
  jobLogs,
  customCourses,
  weeklyPlan,
  editingStudy,
  editingJob,
  onSaveStudy,
  onSaveJob,
  onCancelEdit,
  onSelectEditStudy,
  onSelectEditJob,
  onAddCustomCourse,
}) => {
  const [studyForm, setStudyForm] = useState<StudyFormState>(() =>
    buildInitialStudyState(studySessions, editingStudy)
  );
  const [jobForm, setJobForm] = useState<JobFormState>(() =>
    buildInitialJobState(editingJob)
  );
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const comboboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStudyForm(buildInitialStudyState(studySessions, editingStudy));
    setErrorMsg(null);
  }, [editingStudy]);

  useEffect(() => {
    setJobForm(buildInitialJobState(editingJob));
    setErrorMsg(null);
  }, [editingJob]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target as Node)) {
        setCourseMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const availableCourses = useMemo(
    () => getMergedCoursesForArea(studyForm.area, customCourses, studySessions),
    [studyForm.area, customCourses, studySessions]
  );

  const filteredCourses = useMemo(() => {
    const q = studyForm.course.trim().toLowerCase();
    if (!q) return availableCourses;
    return availableCourses.filter((c) => c.toLowerCase().includes(q));
  }, [availableCourses, studyForm.course]);

  const exactCourseMatch = useMemo(() => {
    const q = studyForm.course.trim().toLowerCase();
    if (!q) return true;
    return availableCourses.some((c) => c.toLowerCase() === q);
  }, [availableCourses, studyForm.course]);

  const soloNum = Math.max(0, parseInt(studyForm.soloExercises, 10) || 0);
  const guidedNum = Math.max(0, parseInt(studyForm.guidedExercises, 10) || 0);
  const totalExercises = soloNum + guidedNum;
  const autonomyPct =
    totalExercises > 0 ? Math.round((soloNum / totalExercises) * 100) : null;

  const todayISO = getTodayISO();
  const todayStats = useMemo(() => {
    const todayStudy = studySessions.filter((s) => s.date === todayISO);
    const todayJobs = jobLogs.filter((j) => j.date === todayISO);
    return {
      studySessionsCount: todayStudy.length,
      studyHours: todayStudy.reduce((acc, s) => acc + (Number(s.studyHours) || 0), 0),
      jobHours: todayJobs.reduce((acc, j) => acc + (Number(j.jobSearchHours) || 0), 0),
      applications: todayJobs.reduce((acc, j) => acc + (Number(j.jobApplications) || 0), 0),
    };
  }, [studySessions, jobLogs, todayISO]);

  const sessionsOnSelectedDate = useMemo(
    () =>
      studySessions
        .filter((s) => s.date === studyForm.date && s.id !== editingStudy?.id)
        .sort((a, b) => a.sessionNumber - b.sessionNumber),
    [studySessions, studyForm.date, editingStudy]
  );

  const recentStudy = useMemo(
    () =>
      [...studySessions]
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.sessionNumber - a.sessionNumber ||
            b.createdAt.localeCompare(a.createdAt)
        )
        .slice(0, 5),
    [studySessions]
  );

  const recentJobs = useMemo(
    () =>
      [...jobLogs]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5),
    [jobLogs]
  );

  const handleStudyDateChange = (newDate: string) => {
    const suggestedSession = editingStudy
      ? studyForm.sessionNumber
      : String(getNextSessionNumberForDate(studySessions, newDate));
    setStudyForm((prev) => ({
      ...prev,
      date: newDate,
      sessionNumber: suggestedSession,
    }));
  };

  const handleAreaChange = (newArea: StudyArea) => {
    setStudyForm((prev) => ({
      ...prev,
      area: newArea,
      course: '',
    }));
    setCourseMenuOpen(false);
  };

  const handleSubmitStudy = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const studyHours = parseFloat(studyForm.studyHours) || 0;
    const sessionNum = Math.max(1, parseInt(studyForm.sessionNumber, 10) || 1);
    const courseTrimmed = studyForm.course.trim();

    if (!studyForm.date) {
      setErrorMsg('Selecciona una fecha válida para la sesión.');
      return;
    }
    if (!courseTrimmed) {
      setErrorMsg('Selecciona o escribe el curso específico dentro del área elegida.');
      return;
    }
    if (studyHours <= 0) {
      setErrorMsg('Ingresa las horas efectivas de estudio mayores a 0.');
      return;
    }

    if (!exactCourseMatch) {
      onAddCustomCourse(studyForm.area, courseTrimmed);
    }

    onSaveStudy(
      {
        date: studyForm.date,
        sessionNumber: sessionNum,
        area: studyForm.area,
        course: courseTrimmed,
        topics: studyForm.topics.trim(),
        studyHours,
        soloExercises: soloNum,
        guidedExercises: guidedNum,
        notes: studyForm.notes.trim(),
      },
      editingStudy?.id
    );

    setSavedBanner(
      editingStudy
        ? `Sesión #${sessionNum} actualizada en LocalStorage.`
        : `Sesión #${sessionNum} guardada en LocalStorage. Lista la sesión #${sessionNum + 1} si estudias otra área hoy.`
    );
    window.setTimeout(() => setSavedBanner(null), 4500);

    if (!editingStudy) {
      const nextNum = Math.max(
        sessionNum + 1,
        getNextSessionNumberForDate(studySessions, studyForm.date) + 1
      );
      setStudyForm((prev) => ({
        ...buildInitialStudyState(studySessions, null, prev.date),
        date: prev.date,
        sessionNumber: String(nextNum),
        area: prev.area,
        course: '',
      }));
    }
  };

  const handleSubmitJob = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const jobHours = parseFloat(jobForm.jobSearchHours) || 0;
    const jobApps = Math.max(0, parseInt(jobForm.jobApplications, 10) || 0);

    if (!jobForm.date) {
      setErrorMsg('Selecciona una fecha válida para el registro de empleo.');
      return;
    }
    if (jobHours <= 0 && jobApps <= 0) {
      setErrorMsg('Ingresa horas dedicadas o cantidad de aplicaciones enviadas.');
      return;
    }

    onSaveJob(
      {
        date: jobForm.date,
        jobSearchHours: Math.max(0, jobHours),
        jobApplications: jobApps,
        notes: jobForm.notes.trim(),
      },
      editingJob?.id
    );

    setSavedBanner(
      editingJob
        ? 'Registro de búsqueda de empleo actualizado en LocalStorage.'
        : 'Registro de búsqueda de empleo guardado en LocalStorage.'
    );
    window.setTimeout(() => setSavedBanner(null), 4500);

    if (!editingJob) {
      setJobForm({
        date: jobForm.date,
        jobSearchHours: '1.5',
        jobApplications: '0',
        notes: '',
      });
    }
  };

  const handleResetStudy = () => {
    if (editingStudy) {
      onCancelEdit();
    } else {
      setStudyForm(buildInitialStudyState(studySessions, null));
    }
    setErrorMsg(null);
  };

  const handleResetJob = () => {
    if (editingJob) {
      onCancelEdit();
    } else {
      setJobForm(buildInitialJobState(null));
    }
    setErrorMsg(null);
  };

  const currentSessionInt = Math.max(1, parseInt(studyForm.sessionNumber, 10) || 1);

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar: Estudio vs Búsqueda de Empleo */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-2 inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            onModeChange('study');
          }}
          className={`h-10 px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'study'
              ? 'bg-sky-400 text-slate-950 font-semibold'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span>Registro de Estudio</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            onModeChange('job');
          }}
          className={`h-10 px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'job'
              ? 'bg-amber-400 text-slate-950 font-semibold'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-slate-100'
          }`}
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          <span>Búsqueda de Empleo Remoto</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 bg-[#111827] border border-slate-800 rounded-xl p-6">
          {savedBanner && (
            <div
              role="status"
              className="mb-5 px-4 py-3 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-emerald-300 text-sm flex items-center gap-2.5"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedBanner}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 rounded-lg bg-red-950/50 border border-red-800/70 text-red-300 text-sm"
            >
              {errorMsg}
            </div>
          )}

          {mode === 'study' ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 mb-6 border-b border-slate-800">
                <div>
                  <h2 className="text-xl font-semibold text-slate-100">
                    {editingStudy
                      ? `Editar sesión #${editingStudy.sessionNumber}`
                      : 'Registro de Sesión de Estudio'}
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Registra cada área estudiada en el día como una sesión numerada (1, 2, 3...).
                  </p>
                </div>
                {editingStudy && (
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitStudy} className="space-y-6">
                {/* Fecha + Número de Sesión */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="study-date"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Fecha
                    </label>
                    <input
                      id="study-date"
                      type="date"
                      value={studyForm.date}
                      onChange={(e) => handleStudyDateChange(e.target.value)}
                      required
                      className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="study-session-num"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Número de sesión del día
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center gap-1 p-1 bg-[#0B1120] border border-slate-700/90 rounded-lg shrink-0">
                        {[1, 2, 3].map((num) => {
                          const selected = currentSessionInt === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() =>
                                setStudyForm((p) => ({ ...p, sessionNumber: String(num) }))
                              }
                              className={`h-8 w-10 rounded-md text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              #{num}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        id="study-session-num"
                        type="number"
                        min="1"
                        max="10"
                        step="1"
                        value={studyForm.sessionNumber}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, sessionNumber: e.target.value }))
                        }
                        aria-label="Número de sesión personalizado"
                        className="w-20 h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>
                    {sessionsOnSelectedDate.length > 0 && (
                      <p className="text-xs text-slate-500 mt-1.5">
                        Ya registradas el {formatShortDateEs(studyForm.date)}:{' '}
                        {sessionsOnSelectedDate
                          .map((s) => `#${s.sessionNumber} (${AREA_META[s.area].shortLabel})`)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Área de estudio + Curso específico */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="study-area"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Área de estudio
                    </label>
                    <select
                      id="study-area"
                      value={studyForm.area}
                      onChange={(e) => handleAreaChange(e.target.value as StudyArea)}
                      className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                    >
                      {STUDY_AREAS.map((area) => (
                        <option key={area} value={area} className="bg-[#0B1120] text-slate-100">
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Subdropdown con input libre para el curso específico */}
                  <div ref={comboboxRef} className="relative">
                    <label
                      htmlFor="study-course"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Curso específico ({AREA_META[studyForm.area].shortLabel})
                    </label>
                    <div className="relative">
                      <input
                        id="study-course"
                        type="text"
                        value={studyForm.course}
                        onFocus={() => setCourseMenuOpen(true)}
                        onChange={(e) => {
                          setStudyForm((p) => ({ ...p, course: e.target.value }));
                          setCourseMenuOpen(true);
                        }}
                        placeholder={`Selecciona o escribe un curso...`}
                        autoComplete="off"
                        required
                        className="w-full h-10 pl-3 pr-10 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                      <button
                        type="button"
                        aria-label="Desplegar cursos del área"
                        onClick={() => setCourseMenuOpen((open) => !open)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${
                            courseMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {courseMenuOpen && (
                      <div className="absolute z-30 mt-1.5 w-full rounded-lg bg-[#0F172A] border border-slate-700 shadow-xl max-h-60 overflow-y-auto py-1">
                        {filteredCourses.map((courseName) => {
                          const selected =
                            courseName.toLowerCase() === studyForm.course.trim().toLowerCase();
                          return (
                            <button
                              key={courseName}
                              type="button"
                              onClick={() => {
                                setStudyForm((p) => ({ ...p, course: courseName }));
                                setCourseMenuOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'text-slate-200 hover:bg-slate-800/80'
                              }`}
                            >
                              <span className="truncate">{courseName}</span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                              )}
                            </button>
                          );
                        })}

                        {!exactCourseMatch && studyForm.course.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = studyForm.course.trim();
                              onAddCustomCourse(studyForm.area, trimmed);
                              setStudyForm((p) => ({ ...p, course: trimmed }));
                              setCourseMenuOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-sm text-sky-300 hover:bg-sky-500/15 border-t border-slate-800 flex items-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Agregar curso: “{studyForm.course.trim()}”
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-slate-500 mt-1.5 truncate">
                      Ref: {AREA_META[studyForm.area].referenceBook}
                    </p>
                  </div>
                </div>

                {/* Capítulos y temas */}
                <div>
                  <label
                    htmlFor="study-topics"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Capítulos y temas cubiertos
                  </label>
                  <input
                    id="study-topics"
                    type="text"
                    value={studyForm.topics}
                    onChange={(e) => setStudyForm((p) => ({ ...p, topics: e.target.value }))}
                    placeholder="Ej. Cap. 5: Teoría de energía de distorsión (von Mises) y factor de seguridad"
                    required
                    className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                  />
                </div>

                {/* Horas y Ejercicios */}
                <div className="pt-4 border-t border-slate-800/80">
                  <h3 className="text-sm font-semibold text-slate-200 mb-3">
                    Tiempo y autonomía de resolución
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="study-hours"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Horas efectivas de estudio
                      </label>
                      <input
                        id="study-hours"
                        type="number"
                        step="0.25"
                        min="0"
                        max="24"
                        value={studyForm.studyHours}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, studyHours: e.target.value }))
                        }
                        required
                        className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="study-solo"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Ejercicios por mi cuenta
                      </label>
                      <input
                        id="study-solo"
                        type="number"
                        step="1"
                        min="0"
                        max="200"
                        value={studyForm.soloExercises}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, soloExercises: e.target.value }))
                        }
                        required
                        className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="study-guided"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Ejercicios con libro o IA
                      </label>
                      <input
                        id="study-guided"
                        type="number"
                        step="1"
                        min="0"
                        max="200"
                        value={studyForm.guidedExercises}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, guidedExercises: e.target.value }))
                        }
                        required
                        className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {autonomyPct !== null && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-tabular text-slate-200">
                        Autonomía de la sesión: {autonomyPct}% ({soloNum}/{totalExercises})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          autonomyPct >= 65
                            ? 'text-emerald-400'
                            : autonomyPct >= 50
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }
                      >
                        {autonomyPct >= 65
                          ? 'Indicador de fortaleza'
                          : autonomyPct >= 50
                          ? 'En consolidación'
                          : 'Posible cuello de botella — repasar teoría'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Notas u obstáculos */}
                <div className="pt-4 border-t border-slate-800/80">
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="study-notes"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Notas u obstáculos de la sesión
                    </label>
                    <span className="text-xs font-mono-tabular text-slate-500">
                      {studyForm.notes.length} / 2000
                    </span>
                  </div>
                  <textarea
                    id="study-notes"
                    rows={8}
                    maxLength={2000}
                    value={studyForm.notes}
                    onChange={(e) => setStudyForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Escribe aquí tus notas de estudio, fórmulas clave, errores detectados o temas por repasar (admite varios párrafos)..."
                    className="w-full min-h-[200px] px-3.5 py-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm leading-relaxed placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400 resize-y"
                  />
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleResetStudy}
                    className="h-10 px-4 rounded-lg border border-slate-700 bg-transparent text-slate-300 hover:bg-slate-800/70 hover:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{editingStudy ? 'Cancelar' : 'Limpiar'}</span>
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {editingStudy
                        ? 'Guardar cambios'
                        : `Guardar sesión #${currentSessionInt}`}
                    </span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 mb-6 border-b border-slate-800">
                <div>
                  <h2 className="text-xl font-semibold text-slate-100">
                    {editingJob
                      ? 'Editar registro de empleo remoto'
                      : 'Registro de Búsqueda de Empleo Remoto'}
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Documenta tu bloque intermedio de postulaciones, ajustes de CV y seguimiento.
                  </p>
                </div>
                {editingJob && (
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitJob} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="job-date"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Fecha
                    </label>
                    <input
                      id="job-date"
                      type="date"
                      value={jobForm.date}
                      onChange={(e) => setJobForm((p) => ({ ...p, date: e.target.value }))}
                      required
                      className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-400/70 focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="job-hours"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Horas dedicadas
                    </label>
                    <input
                      id="job-hours"
                      type="number"
                      step="0.25"
                      min="0"
                      max="24"
                      value={jobForm.jobSearchHours}
                      onChange={(e) =>
                        setJobForm((p) => ({ ...p, jobSearchHours: e.target.value }))
                      }
                      required
                      className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-400/70 focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="job-apps"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Trabajos aplicados
                    </label>
                    <input
                      id="job-apps"
                      type="number"
                      step="1"
                      min="0"
                      max="200"
                      value={jobForm.jobApplications}
                      onChange={(e) =>
                        setJobForm((p) => ({ ...p, jobApplications: e.target.value }))
                      }
                      required
                      className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-400/70 focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="job-notes"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Notas, vacantes o seguimiento
                  </label>
                  <textarea
                    id="job-notes"
                    rows={4}
                    value={jobForm.notes}
                    onChange={(e) => setJobForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Ej. Apliqué a 4 roles de diseño CAD en LinkedIn, actualicé portafolio de SolidWorks y envié seguimiento a reclutador..."
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/70 focus:border-amber-400 resize-y"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleResetJob}
                    className="h-10 px-4 rounded-lg border border-slate-700 bg-transparent text-slate-300 hover:bg-slate-800/70 hover:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{editingJob ? 'Cancelar' : 'Limpiar'}</span>
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {editingJob ? 'Guardar cambios' : 'Guardar registro de empleo'}
                    </span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Right Context Column: Resumen de Hoy + Registros Recientes */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs text-slate-400">{formatFullDateEs(todayISO)}</p>
              <span className="text-xs font-mono-tabular text-slate-400">
                {todayStats.studySessionsCount}{' '}
                {todayStats.studySessionsCount === 1 ? 'sesión' : 'sesiones'}
              </span>
            </div>
            <h3 className="text-base font-semibold text-slate-100 mt-0.5">Resumen de hoy</h3>

            <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-800/80">
              <div>
                <div className="text-xs text-slate-400">Estudio</div>
                <div className="text-xl font-semibold font-mono-tabular text-slate-100 mt-0.5">
                  {todayStats.studyHours.toFixed(1)}h
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Empleo</div>
                <div className="text-xl font-semibold font-mono-tabular text-slate-100 mt-0.5">
                  {todayStats.jobHours.toFixed(1)}h
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Aplicaciones</div>
                <div className="text-xl font-semibold font-mono-tabular text-slate-100 mt-0.5">
                  {todayStats.applications}
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Restante estudio ({weeklyPlan.studyGoalHours} h/sem)</span>
                <span className="font-mono-tabular text-sky-300">
                  {weeklyPlan.studyRemaining.toFixed(1)} h
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Ritmo diario estudio</span>
                <span className="font-mono-tabular text-slate-200">
                  {weeklyPlan.dailyStudyNeeded.toFixed(1)} h/día
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Restante empleo (10 h/sem)</span>
                <span className="font-mono-tabular text-amber-300">
                  {weeklyPlan.jobRemaining.toFixed(1)} h
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
            <h3 className="text-base font-semibold text-slate-100">
              {mode === 'study' ? 'Sesiones de estudio recientes' : 'Registros de empleo recientes'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Haz clic en editar si necesitas corregir algún dato.
            </p>

            {mode === 'study' ? (
              recentStudy.length === 0 ? (
                <p className="text-sm text-slate-500 mt-4 pt-4 border-t border-slate-800/80">
                  Todavía no tienes sesiones de estudio guardadas.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-800/80">
                  {recentStudy.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-3 first:pt-2 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tabular">
                            {formatShortDateEs(entry.date)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-slate-200">
                            Sesión #{entry.sessionNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={AREA_META[entry.area].textClass}>
                            {AREA_META[entry.area].shortLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-slate-300">
                            {entry.studyHours.toFixed(1)}h
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-200 truncate mt-0.5">
                          {entry.course}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {entry.topics}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectEditStudy(entry)}
                        aria-label={`Editar sesión ${entry.sessionNumber} del ${entry.date}`}
                        className="p-1.5 text-slate-400 hover:text-sky-300 transition-colors shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : recentJobs.length === 0 ? (
              <p className="text-sm text-slate-500 mt-4 pt-4 border-t border-slate-800/80">
                Todavía no tienes registros de búsqueda de empleo.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-800/80">
                {recentJobs.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-3 first:pt-2 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <span className="font-mono-tabular">
                          {formatShortDateEs(entry.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-amber-300">
                          {entry.jobSearchHours.toFixed(1)}h
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-slate-200">
                          {entry.jobApplications}{' '}
                          {entry.jobApplications === 1 ? 'aplicación' : 'aplicaciones'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-1">
                        {entry.notes || 'Sin notas registradas'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectEditJob(entry)}
                      aria-label={`Editar registro de empleo del ${entry.date}`}
                      className="p-1.5 text-slate-400 hover:text-amber-300 transition-colors shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
