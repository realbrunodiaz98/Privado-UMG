import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AREA_META,
  CourseItem,
  DEFAULT_COURSES_BY_AREA,
  JobSearchEntry,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
  WeeklyPlanMetrics,
} from '../types/study';
import {
  formatDurationHm,
  formatFullDateEs,
  formatShortDateEs,
  getNextSessionNumberForDate,
  getTodayISO,
  hoursToHoursMinutes,
} from '../utils/analytics';

export type LogFormMode = 'study' | 'job';

interface DailyLogFormProps {
  mode: LogFormMode;
  onModeChange: (mode: LogFormMode) => void;
  studySessions: StudySessionEntry[];
  jobLogs: JobSearchEntry[];
  courses: CourseItem[];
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
  onAddCourse: (area: StudyArea, courseName: string) => Promise<boolean>;
  onEditCourse: (courseId: string, newName: string) => Promise<boolean>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onRestoreDefaultCourses: (area: StudyArea) => Promise<number>;
}

interface StudyFormState {
  date: string;
  sessionNumber: string;
  area: StudyArea;
  course: string;
  topics: string;
  studyHoursInt: string;
  studyMinutesInt: string;
  soloExercises: string;
  guidedExercises: string;
  oralDefenseRounds: string;
  oralQuestionsPerRound: string;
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
    const { hours, minutes } = hoursToHoursMinutes(entry.studyHours);
    return {
      date: entry.date,
      sessionNumber: String(entry.sessionNumber || 1),
      area: entry.area,
      course: entry.course,
      topics: entry.topics,
      studyHoursInt: String(hours),
      studyMinutesInt: String(minutes),
      soloExercises: String(entry.soloExercises),
      guidedExercises: String(entry.guidedExercises),
      oralDefenseRounds: String(entry.oralDefenseRounds ?? 0),
      oralQuestionsPerRound: String(entry.oralQuestionsPerRound ?? 0),
      notes: entry.notes,
    };
  }
  const targetDate = dateOverride ?? getTodayISO();
  const nextSession = getNextSessionNumberForDate(studySessions, targetDate);
  return {
    date: targetDate,
    sessionNumber: String(nextSession),
    area: 'Conversión de Energía',
    course: '',
    topics: '',
    studyHoursInt: '2',
    studyMinutesInt: '0',
    soloExercises: '0',
    guidedExercises: '0',
    oralDefenseRounds: '0',
    oralQuestionsPerRound: '0',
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
  courses,
  weeklyPlan,
  editingStudy,
  editingJob,
  onSaveStudy,
  onSaveJob,
  onCancelEdit,
  onSelectEditStudy,
  onSelectEditJob,
  onAddCourse,
  onEditCourse,
  onDeleteCourse,
  onRestoreDefaultCourses,
}) => {
  const [studyForm, setStudyForm] = useState<StudyFormState>(() =>
    buildInitialStudyState(studySessions, editingStudy)
  );
  const [jobForm, setJobForm] = useState<JobFormState>(() =>
    buildInitialJobState(editingJob)
  );
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);
  const [manageCoursesOpen, setManageCoursesOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingCourseDraft, setEditingCourseDraft] = useState('');
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [newCourseDraft, setNewCourseDraft] = useState('');
  const [courseActionError, setCourseActionError] = useState<string | null>(null);
  const [courseBusy, setCourseBusy] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const comboboxRef = useRef<HTMLDivElement>(null);
  const managePanelRef = useRef<HTMLDivElement>(null);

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
      const target = event.target as Node;
      const insideCombo = Boolean(comboboxRef.current?.contains(target));
      const insideManager = Boolean(managePanelRef.current?.contains(target));

      if (!insideCombo) {
        setCourseMenuOpen(false);
      }
      if (!insideCombo && !insideManager) {
        setEditingCourseId(null);
        setConfirmDeleteCourseId(null);
        setCourseActionError(null);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const areaCourses = useMemo(
    () => courses.filter((c) => c.area === studyForm.area),
    [courses, studyForm.area]
  );

  const filteredCourses = useMemo(() => {
    const q = studyForm.course.trim().toLowerCase();
    if (!q) return areaCourses;
    return areaCourses.filter((c) => c.name.toLowerCase().includes(q));
  }, [areaCourses, studyForm.course]);

  const exactCourseMatch = useMemo(() => {
    const q = studyForm.course.trim().toLowerCase();
    if (!q) return true;
    return areaCourses.some((c) => c.name.toLowerCase() === q);
  }, [areaCourses, studyForm.course]);

  const missingDefaultsCount = useMemo(() => {
    const existingKeys = new Set(areaCourses.map((c) => c.name.trim().toLowerCase()));
    return DEFAULT_COURSES_BY_AREA[studyForm.area].filter(
      (name) => !existingKeys.has(name.toLowerCase())
    ).length;
  }, [areaCourses, studyForm.area]);

  const soloNum = Math.max(0, parseInt(studyForm.soloExercises, 10) || 0);
  const guidedNum = Math.max(0, parseInt(studyForm.guidedExercises, 10) || 0);
  const oralRoundsNum = Math.max(
    0,
    Math.min(100, parseInt(studyForm.oralDefenseRounds, 10) || 0)
  );
  const oralQuestionsNum = Math.max(
    0,
    Math.min(200, parseInt(studyForm.oralQuestionsPerRound, 10) || 0)
  );
  const totalOralQuestions = oralRoundsNum * oralQuestionsNum;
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
    setEditingCourseId(null);
    setConfirmDeleteCourseId(null);
    setCourseActionError(null);
    setNewCourseDraft('');
  };

  const handleStartCourseEdit = (course: CourseItem) => {
    setConfirmDeleteCourseId(null);
    setCourseActionError(null);
    setEditingCourseId(course.id);
    setEditingCourseDraft(course.name);
  };

  const handleSaveCourseEdit = async (course: CourseItem) => {
    const trimmed = editingCourseDraft.trim();
    if (!trimmed) {
      setCourseActionError('El nombre del curso no puede estar vacío.');
      return;
    }

    const duplicate = areaCourses.some(
      (c) => c.id !== course.id && c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setCourseActionError('Ya existe otro curso con ese nombre en esta área.');
      return;
    }

    setCourseBusy(true);
    setCourseActionError(null);
    try {
      const ok = await onEditCourse(course.id, trimmed);
      if (ok) {
        if (studyForm.course.trim().toLowerCase() === course.name.trim().toLowerCase()) {
          setStudyForm((prev) => ({ ...prev, course: trimmed }));
        }
        setEditingCourseId(null);
        setEditingCourseDraft('');
      }
    } finally {
      setCourseBusy(false);
    }
  };

  const handleConfirmCourseDelete = async (course: CourseItem) => {
    setCourseBusy(true);
    setCourseActionError(null);
    try {
      await onDeleteCourse(course.id);
      if (studyForm.course.trim().toLowerCase() === course.name.trim().toLowerCase()) {
        setStudyForm((prev) => ({ ...prev, course: '' }));
      }
      setConfirmDeleteCourseId(null);
      if (editingCourseId === course.id) {
        setEditingCourseId(null);
      }
    } finally {
      setCourseBusy(false);
    }
  };

  const handleQuickAddCourseFromManager = async () => {
    const trimmed = newCourseDraft.trim();
    if (!trimmed) return;

    const duplicate = areaCourses.some(
      (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setCourseActionError('Ese curso ya está en la lista de esta área.');
      return;
    }

    setCourseBusy(true);
    setCourseActionError(null);
    try {
      const ok = await onAddCourse(studyForm.area, trimmed);
      if (ok) {
        setNewCourseDraft('');
        setStudyForm((prev) => ({ ...prev, course: trimmed }));
      }
    } finally {
      setCourseBusy(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setCourseBusy(true);
    setCourseActionError(null);
    try {
      await onRestoreDefaultCourses(studyForm.area);
    } finally {
      setCourseBusy(false);
    }
  };

  const handleSubmitStudy = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedHours = Math.max(0, parseInt(studyForm.studyHoursInt, 10) || 0);
    const parsedMinutes = parseInt(studyForm.studyMinutesInt, 10) || 0;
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
    if (parsedMinutes < 0 || parsedMinutes > 59) {
      setErrorMsg('Ingresa los minutos exactos entre 0 y 59.');
      return;
    }
    const totalMinutes = parsedHours * 60 + parsedMinutes;
    if (totalMinutes <= 0) {
      setErrorMsg('Ingresa un tiempo efectivo de estudio mayor a 0 minutos.');
      return;
    }
    if (totalMinutes > 24 * 60) {
      setErrorMsg('El tiempo de estudio por sesión no puede exceder 24 horas.');
      return;
    }

    const studyHours = Number((totalMinutes / 60).toFixed(4));

    if (!exactCourseMatch) {
      void onAddCourse(studyForm.area, courseTrimmed);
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
        oralDefenseRounds: oralRoundsNum,
        oralQuestionsPerRound: oralQuestionsNum,
        notes: studyForm.notes.trim(),
      },
      editingStudy?.id
    );

    setSavedBanner(
      editingStudy
        ? `Sesión #${sessionNum} actualizada correctamente.`
        : `Sesión #${sessionNum} guardada. Lista la sesión #${sessionNum + 1} si estudias otra área hoy.`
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
        ? 'Registro de búsqueda de empleo actualizado.'
        : 'Registro de búsqueda de empleo guardado.'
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

                  {/* Subdropdown con input libre + edición y eliminación en línea */}
                  <div ref={comboboxRef} className="relative">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="study-course"
                        className="block text-xs font-medium text-slate-300 truncate"
                      >
                        Curso específico ({AREA_META[studyForm.area].shortLabel})
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setManageCoursesOpen((open) => !open);
                          setCourseMenuOpen(false);
                          setEditingCourseId(null);
                          setConfirmDeleteCourseId(null);
                          setCourseActionError(null);
                        }}
                        className={`text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          manageCoursesOpen
                            ? 'text-sky-300'
                            : 'text-slate-400 hover:text-sky-300'
                        }`}
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>
                          {manageCoursesOpen
                            ? 'Ocultar lista'
                            : `Editar lista (${areaCourses.length})`}
                        </span>
                      </button>
                    </div>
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
                        placeholder="Selecciona o escribe un curso..."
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
                      <div className="absolute z-30 mt-1.5 w-full rounded-lg bg-[#0F172A] border border-slate-700 shadow-xl max-h-72 overflow-y-auto py-1">
                        {courseActionError && (
                          <div className="mx-2 my-1 px-2.5 py-1.5 rounded bg-red-950/60 border border-red-800/70 text-xs text-red-300">
                            {courseActionError}
                          </div>
                        )}

                        {filteredCourses.length === 0 && (
                          <div className="px-3 py-2.5 text-xs text-slate-500">
                            {areaCourses.length === 0
                              ? 'No hay cursos enlistados en esta área.'
                              : 'Sin coincidencias en la lista.'}
                          </div>
                        )}

                        {filteredCourses.map((courseItem) => {
                          const selected =
                            courseItem.name.toLowerCase() === studyForm.course.trim().toLowerCase();
                          const isEditingRow = editingCourseId === courseItem.id;
                          const isDeletingRow = confirmDeleteCourseId === courseItem.id;

                          if (isEditingRow) {
                            return (
                              <div
                                key={courseItem.id}
                                className="px-2.5 py-1.5 flex items-center gap-1.5 bg-slate-800/70"
                              >
                                <input
                                  type="text"
                                  maxLength={160}
                                  value={editingCourseDraft}
                                  onChange={(e) => setEditingCourseDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      void handleSaveCourseEdit(courseItem);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      setEditingCourseId(null);
                                      setCourseActionError(null);
                                    }
                                  }}
                                  autoFocus
                                  aria-label={`Nuevo nombre para ${courseItem.name}`}
                                  className="flex-1 min-w-0 h-8 px-2 rounded bg-[#0B1120] border border-sky-400/70 text-xs text-slate-100 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={courseBusy}
                                  onClick={() => void handleSaveCourseEdit(courseItem)}
                                  aria-label="Guardar nombre del curso"
                                  className="p-1.5 rounded text-emerald-400 hover:bg-emerald-500/15 disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCourseId(null);
                                    setCourseActionError(null);
                                  }}
                                  aria-label="Cancelar edición del curso"
                                  className="p-1.5 rounded text-slate-400 hover:bg-slate-700 hover:text-slate-200 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={courseItem.id}
                              className={`px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                                selected
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'text-slate-200 hover:bg-slate-800/80'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setStudyForm((p) => ({ ...p, course: courseItem.name }));
                                  setCourseMenuOpen(false);
                                  setEditingCourseId(null);
                                  setConfirmDeleteCourseId(null);
                                  setCourseActionError(null);
                                }}
                                className="flex-1 min-w-0 text-left text-sm py-0.5 flex items-center gap-2 cursor-pointer"
                              >
                                <span className="truncate">{courseItem.name}</span>
                                {selected && (
                                  <Check className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                                )}
                              </button>

                              {isDeletingRow ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={courseBusy}
                                    onClick={() => void handleConfirmCourseDelete(courseItem)}
                                    className="px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-medium disabled:opacity-50 cursor-pointer"
                                  >
                                    Borrar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCourseId(null)}
                                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleStartCourseEdit(courseItem)}
                                    aria-label={`Editar curso ${courseItem.name}`}
                                    title="Renombrar curso"
                                    className="p-1.5 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCourseId(null);
                                      setCourseActionError(null);
                                      setConfirmDeleteCourseId(courseItem.id);
                                    }}
                                    aria-label={`Eliminar curso ${courseItem.name}`}
                                    title="Eliminar curso"
                                    className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-700/60 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {!exactCourseMatch && studyForm.course.trim().length > 0 && (
                          <button
                            type="button"
                            disabled={courseBusy}
                            onClick={async () => {
                              const trimmed = studyForm.course.trim();
                              setCourseBusy(true);
                              try {
                                await onAddCourse(studyForm.area, trimmed);
                                setStudyForm((p) => ({ ...p, course: trimmed }));
                                setCourseMenuOpen(false);
                              } finally {
                                setCourseBusy(false);
                              }
                            }}
                            className="w-full text-left px-3 py-2 text-sm text-sky-300 hover:bg-sky-500/15 border-t border-slate-800 flex items-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Agregar curso: “{studyForm.course.trim()}”
                            </span>
                          </button>
                        )}

                        {missingDefaultsCount > 0 && (
                          <button
                            type="button"
                            disabled={courseBusy}
                            onClick={() => void handleRestoreDefaults()}
                            className="w-full text-left px-3 py-2 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 border-t border-slate-800 flex items-center gap-2 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            <span>
                              Restaurar {missingDefaultsCount}{' '}
                              {missingDefaultsCount === 1
                                ? 'curso sugerido'
                                : 'cursos sugeridos'}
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

                {/* Panel expandible para gestionar los cursos del área seleccionada */}
                {manageCoursesOpen && (
                  <div
                    ref={managePanelRef}
                    className="rounded-lg bg-[#0B1120] border border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">
                          Cursos enlistados en {studyForm.area}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Renombrar actualiza también tus sesiones anteriores de este curso. Eliminar solo lo quita del menú.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {missingDefaultsCount > 0 && (
                          <button
                            type="button"
                            disabled={courseBusy}
                            onClick={() => void handleRestoreDefaults()}
                            className="h-8 px-2.5 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restaurar sugeridos</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setManageCoursesOpen(false);
                            setEditingCourseId(null);
                            setConfirmDeleteCourseId(null);
                            setCourseActionError(null);
                          }}
                          aria-label="Cerrar editor de cursos"
                          className="h-8 w-8 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {courseActionError && (
                      <div className="px-3 py-2 rounded-md bg-red-950/60 border border-red-800/70 text-xs text-red-300">
                        {courseActionError}
                      </div>
                    )}

                    {/* Agregar nuevo curso rápido */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={160}
                        value={newCourseDraft}
                        onChange={(e) => {
                          setNewCourseDraft(e.target.value);
                          setCourseActionError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            void handleQuickAddCourseFromManager();
                          }
                        }}
                        placeholder={`Agregar nuevo curso a ${AREA_META[studyForm.area].shortLabel}...`}
                        className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#111827] border border-slate-700/90 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                      <button
                        type="button"
                        disabled={courseBusy || !newCourseDraft.trim()}
                        onClick={() => void handleQuickAddCourseFromManager()}
                        className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
                      </button>
                    </div>

                    {/* Lista editable de cursos del área */}
                    {areaCourses.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">
                        No quedan cursos en esta área. Agrega uno arriba o restaura los sugeridos.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-800/80 max-h-60 overflow-y-auto">
                        {areaCourses.map((courseItem) => {
                          const isEditingRow = editingCourseId === courseItem.id;
                          const isDeletingRow = confirmDeleteCourseId === courseItem.id;
                          const isSelected =
                            courseItem.name.toLowerCase() === studyForm.course.trim().toLowerCase();

                          return (
                            <div
                              key={courseItem.id}
                              className="py-2 flex items-center justify-between gap-2"
                            >
                              {isEditingRow ? (
                                <div className="flex-1 flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    maxLength={160}
                                    value={editingCourseDraft}
                                    onChange={(e) => setEditingCourseDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        void handleSaveCourseEdit(courseItem);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setEditingCourseId(null);
                                        setCourseActionError(null);
                                      }
                                    }}
                                    autoFocus
                                    aria-label={`Renombrar curso ${courseItem.name}`}
                                    className="flex-1 min-w-0 h-9 px-2.5 rounded-md bg-[#111827] border border-sky-400/70 text-xs text-slate-100 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={courseBusy}
                                    onClick={() => void handleSaveCourseEdit(courseItem)}
                                    aria-label="Guardar cambio de nombre"
                                    className="h-9 px-2.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Guardar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCourseId(null);
                                      setCourseActionError(null);
                                    }}
                                    aria-label="Cancelar edición"
                                    className="h-9 px-2 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStudyForm((p) => ({ ...p, course: courseItem.name }))
                                    }
                                    className={`flex-1 min-w-0 text-left text-xs sm:text-sm truncate cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'text-sky-300 font-medium'
                                        : 'text-slate-200 hover:text-sky-300'
                                    }`}
                                  >
                                    {courseItem.name}
                                  </button>

                                  {isDeletingRow ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={courseBusy}
                                        onClick={() => void handleConfirmCourseDelete(courseItem)}
                                        className="h-8 px-2.5 rounded-md bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-medium disabled:opacity-50 cursor-pointer"
                                      >
                                        Eliminar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCourseId(null)}
                                        className="h-8 px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleStartCourseEdit(courseItem)}
                                        aria-label={`Editar ${courseItem.name}`}
                                        className="h-8 px-2 rounded-md text-xs text-slate-400 hover:text-sky-300 hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Editar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingCourseId(null);
                                          setCourseActionError(null);
                                          setConfirmDeleteCourseId(courseItem.id);
                                        }}
                                        aria-label={`Eliminar ${courseItem.name}`}
                                        className="h-8 px-2 rounded-md text-xs text-slate-400 hover:text-red-400 hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Eliminar</span>
                                      </button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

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
                      <span className="block text-xs font-medium text-slate-300 mb-1.5">
                        Tiempo efectivo de estudio
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="relative">
                          <input
                            id="study-hours"
                            type="number"
                            step="1"
                            min="0"
                            max="24"
                            value={studyForm.studyHoursInt}
                            onChange={(e) =>
                              setStudyForm((p) => ({ ...p, studyHoursInt: e.target.value }))
                            }
                            aria-label="Horas efectivas de estudio"
                            required
                            className="w-full h-10 pl-3 pr-7 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                          />
                          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 font-mono-tabular">
                            h
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            id="study-minutes"
                            type="number"
                            step="1"
                            min="0"
                            max="59"
                            value={studyForm.studyMinutesInt}
                            onChange={(e) =>
                              setStudyForm((p) => ({ ...p, studyMinutesInt: e.target.value }))
                            }
                            aria-label="Minutos efectivos de estudio"
                            required
                            className="w-full h-10 pl-3 pr-10 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                          />
                          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 font-mono-tabular">
                            min
                          </span>
                        </div>
                      </div>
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

                  {/* Defensa oral (rondas y preguntas por ronda lado a lado) */}
                  <div className="mt-4 pt-4 border-t border-slate-800/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="study-oral-rounds"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Rondas de defensa oral
                      </label>
                      <input
                        id="study-oral-rounds"
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={studyForm.oralDefenseRounds}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, oralDefenseRounds: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="study-oral-questions"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Preguntas por ronda
                      </label>
                      <input
                        id="study-oral-questions"
                        type="number"
                        step="1"
                        min="0"
                        max="200"
                        value={studyForm.oralQuestionsPerRound}
                        onChange={(e) =>
                          setStudyForm((p) => ({ ...p, oralQuestionsPerRound: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-lg bg-[#0B1120] border border-slate-700/90 text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-400/70 focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {oralRoundsNum > 0 && (
                    <div className="mt-2.5 text-xs text-slate-400 font-mono-tabular">
                      Defensa oral:{' '}
                      <span className="text-sky-300">
                        {oralRoundsNum} {oralRoundsNum === 1 ? 'ronda' : 'rondas'}
                      </span>
                      {oralQuestionsNum > 0 && (
                        <>
                          {' × '}
                          <span className="text-slate-200">
                            {oralQuestionsNum}{' '}
                            {oralQuestionsNum === 1 ? 'pregunta' : 'preguntas'}
                          </span>
                          {' = '}
                          <span className="text-emerald-400 font-medium">
                            {totalOralQuestions} preguntas defendidas
                          </span>
                        </>
                      )}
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
                  {formatDurationHm(todayStats.studyHours)}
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
                <span>Total esta semana</span>
                <span className="font-mono-tabular text-sky-300">
                  {formatDurationHm(weeklyPlan.weekStudyHours)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Promedio últimos 7 días</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatDurationHm(weeklyPlan.last7DaysAvgHours)}/día
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Cursos cerrados</span>
                <span className="font-mono-tabular text-emerald-400">
                  {courses.filter((c) => c.status === 'Cerrado').length} / {courses.length}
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
                            {formatDurationHm(entry.studyHours)}
                          </span>
                          {(entry.oralDefenseRounds ?? 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular text-sky-300">
                                {entry.oralDefenseRounds}{' '}
                                {entry.oralDefenseRounds === 1 ? 'ronda oral' : 'rondas orales'}
                                {(entry.oralQuestionsPerRound ?? 0) > 0
                                  ? ` (${
                                      (entry.oralDefenseRounds ?? 0) *
                                      (entry.oralQuestionsPerRound ?? 0)
                                    } preg.)`
                                  : ''}
                              </span>
                            </>
                          )}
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
