import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Cloud,
  CloudOff,
  Download,
  FileCode2,
  History,
  LogIn,
  LogOut,
  Plus,
  Upload,
} from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { DailyLogForm, LogFormMode } from './components/DailyLogForm';
import { HistoryTable } from './components/HistoryTable';
import { auth, googleProvider } from './firebase';
import {
  createCourseInCloud,
  createJobLogInCloud,
  createStudySessionInCloud,
  deleteCourseInCloud,
  deleteJobLogInCloud,
  deleteStudySessionInCloud,
  ensureUserWorkspace,
  migrateLocalDataToCloud,
  renameCourseInCloudSessions,
  restoreDefaultCoursesInCloud,
  subscribeToUserData,
  updateCourseInCloud,
  updateCourseStatusInCloud,
  updateJobLogInCloud,
  updateStudySessionInCloud,
} from './services/firestoreSync';
import {
  AREA_META,
  CourseItem,
  CourseStatus,
  JobSearchEntry,
  MILESTONE_MASTERS_START_ISO,
  OFFICIAL_COURSES_BY_AREA,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from './types/study';
import {
  calculateAreaDiagnostics,
  calculateCourseDiagnostics,
  calculateStreaks,
  calculateWeeklyPlan,
  daysUntilISO,
} from './utils/analytics';
import { exportEntriesToCSV, exportStandaloneHTML } from './utils/exporters';
import {
  createSampleData,
  generateLocalCourseId,
  loadCourseCatalog,
  loadStoredData,
  saveCourseCatalog,
  saveJobLogs,
  saveStudySessions,
} from './utils/storage';

type ActiveSection = 'dashboard' | 'study-log' | 'job-log' | 'history';

const SECTION_LABELS: Record<ActiveSection, string> = {
  dashboard: 'Dashboard y Métricas',
  'study-log': 'Registro de Estudio',
  'job-log': 'Búsqueda de Empleo Remoto',
  history: 'Historial de Sesiones',
};

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');

  // Auth & Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [migratingLocal, setMigratingLocal] = useState(false);
  const [migrationDismissed, setMigrationDismissed] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // LocalStorage State (active when signed out; also used for local-to-cloud migration)
  const [initialLocal] = useState(() => loadStoredData());
  const [localStudySessions, setLocalStudySessions] = useState<StudySessionEntry[]>(
    initialLocal.studySessions
  );
  const [localJobLogs, setLocalJobLogs] = useState<JobSearchEntry[]>(initialLocal.jobLogs);
  const [localCourses, setLocalCourses] = useState<CourseItem[]>(() => loadCourseCatalog());

  // Cloud State (active when signed in)
  const [cloudStudySessions, setCloudStudySessions] = useState<StudySessionEntry[]>([]);
  const [cloudJobLogs, setCloudJobLogs] = useState<JobSearchEntry[]>([]);
  const [cloudCourses, setCloudCourses] = useState<CourseItem[]>([]);

  const [editingStudy, setEditingStudy] = useState<StudySessionEntry | null>(null);
  const [editingJob, setEditingJob] = useState<JobSearchEntry | null>(null);

  // Keep LocalStorage synced when local state changes
  useEffect(() => {
    saveStudySessions(localStudySessions);
  }, [localStudySessions]);

  useEffect(() => {
    saveJobLogs(localJobLogs);
  }, [localJobLogs]);

  useEffect(() => {
    saveCourseCatalog(localCourses);
  }, [localCourses]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setCloudError(null);
      if (!firebaseUser) {
        setCloudStudySessions([]);
        setCloudJobLogs([]);
        setCloudCourses([]);
        setCloudLoading(false);
      }
    });
    return () => unsubAuth();
  }, []);

  // Bootstrap parent workspace & attach Firestore real-time listeners once authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    let unsubscribeData: (() => void) | null = null;
    setCloudLoading(true);
    setCloudError(null);

    const startSync = async () => {
      try {
        await ensureUserWorkspace(user.uid, user.displayName || '');
        if (cancelled) return;

        unsubscribeData = subscribeToUserData(user.uid, {
          onStudySessions: (sessions) => {
            if (!cancelled) {
              setCloudStudySessions(sessions);
              setCloudLoading(false);
            }
          },
          onJobLogs: (logs) => {
            if (!cancelled) {
              setCloudJobLogs(logs);
              setCloudLoading(false);
            }
          },
          onCourses: (items) => {
            if (!cancelled) {
              setCloudCourses(items);
            }
          },
          onError: (err) => {
            if (!cancelled) {
              setCloudLoading(false);
              setCloudError(
                err.message.toLowerCase().includes('quota exceeded')
                  ? 'Se alcanzó el límite diario de cuota de Firestore. Intenta de nuevo mañana.'
                  : 'No se pudo sincronizar con la nube. Verifica tu conexión o vuelve a iniciar sesión.'
              );
            }
          },
        });
      } catch (err) {
        if (!cancelled) {
          setCloudLoading(false);
          const msg = err instanceof Error ? err.message : '';
          setCloudError(
            msg.toLowerCase().includes('quota exceeded')
              ? 'Se alcanzó el límite diario de cuota de Firestore. Intenta de nuevo mañana.'
              : 'No se pudo inicializar tu espacio en la nube. Intenta recargar.'
          );
        }
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (unsubscribeData) unsubscribeData();
    };
  }, [authReady, user]);

  // Active dataset switches seamlessly between Cloud (signed in) and LocalStorage (signed out)
  const isCloudMode = Boolean(user);
  const studySessions = isCloudMode ? cloudStudySessions : localStudySessions;
  const jobLogs = isCloudMode ? cloudJobLogs : localJobLogs;
  const courses = isCloudMode ? cloudCourses : localCourses;

  const localRealStudyCount = useMemo(
    () => localStudySessions.filter((s) => !s.isDemo).length,
    [localStudySessions]
  );
  const localRealJobCount = useMemo(
    () => localJobLogs.filter((j) => !j.isDemo).length,
    [localJobLogs]
  );
  const hasPendingLocalMigration =
    isCloudMode &&
    !migrationDismissed &&
    (localRealStudyCount > 0 || localRealJobCount > 0);

  const streak = useMemo(() => calculateStreaks(studySessions), [studySessions]);
  const weeklyPlan = useMemo(
    () => calculateWeeklyPlan(studySessions, jobLogs),
    [studySessions, jobLogs]
  );
  const areaDiagnostics = useMemo(
    () => calculateAreaDiagnostics(studySessions),
    [studySessions]
  );
  const courseDiagnostics = useMemo(
    () => calculateCourseDiagnostics(studySessions),
    [studySessions]
  );
  const hasDemoData = useMemo(
    () =>
      !isCloudMode &&
      (localStudySessions.some((s) => s.isDemo) || localJobLogs.some((j) => j.isDemo)),
    [isCloudMode, localStudySessions, localJobLogs]
  );

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setEditingStudy(null);
      setEditingJob(null);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setCloudError(
          'No se pudo completar el inicio de sesión con Google. Permite las ventanas emergentes e intenta de nuevo.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signOut(auth);
      setEditingStudy(null);
      setEditingJob(null);
      setMigrationDismissed(false);
    } catch {
      setCloudError('No se pudo cerrar sesión. Intenta de nuevo.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleMigrateLocalToCloud = async () => {
    if (!user) return;
    setMigratingLocal(true);
    setCloudError(null);
    try {
      const count = await migrateLocalDataToCloud(
        user.uid,
        user.displayName || '',
        localStudySessions,
        localJobLogs,
        localCourses
      );
      // Clear local non-demo copies once confirmed in Firestore so they aren't migrated twice
      setLocalStudySessions([]);
      setLocalJobLogs([]);
      setSyncNotice(
        `Se subieron ${count} registros locales a tu cuenta en la nube. Ya puedes verlos desde tu celular.`
      );
      window.setTimeout(() => setSyncNotice(null), 6000);
    } catch {
      setCloudError('Error al subir tus registros locales a la nube. Intenta nuevamente.');
    } finally {
      setMigratingLocal(false);
    }
  };

  const handleSaveStudy = async (
    payload: Omit<StudySessionEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    setCloudError(null);
    if (user) {
      try {
        if (editingId) {
          await updateStudySessionInCloud(user.uid, editingId, payload);
          setEditingStudy(null);
        } else {
          await createStudySessionInCloud(user.uid, payload);
        }
      } catch {
        setCloudError('No se pudo guardar la sesión de estudio en la nube.');
      }
      return;
    }

    if (editingId) {
      setLocalStudySessions((prev) =>
        prev.map((item) =>
          item.id === editingId ? { ...item, ...payload, isDemo: false } : item
        )
      );
      setEditingStudy(null);
    } else {
      const newEntry: StudySessionEntry = {
        ...payload,
        id: generateLocalId('study'),
        createdAt: new Date().toISOString(),
        isDemo: false,
      };
      setLocalStudySessions((prev) => [newEntry, ...prev]);
    }
  };

  const handleSaveJob = async (
    payload: Omit<JobSearchEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    setCloudError(null);
    if (user) {
      try {
        if (editingId) {
          await updateJobLogInCloud(user.uid, editingId, payload);
          setEditingJob(null);
        } else {
          await createJobLogInCloud(user.uid, payload);
        }
      } catch {
        setCloudError('No se pudo guardar el registro de empleo en la nube.');
      }
      return;
    }

    if (editingId) {
      setLocalJobLogs((prev) =>
        prev.map((item) =>
          item.id === editingId ? { ...item, ...payload, isDemo: false } : item
        )
      );
      setEditingJob(null);
    } else {
      const newEntry: JobSearchEntry = {
        ...payload,
        id: generateLocalId('job'),
        createdAt: new Date().toISOString(),
        isDemo: false,
      };
      setLocalJobLogs((prev) => [newEntry, ...prev]);
    }
  };

  const handleDeleteStudy = async (id: string) => {
    setCloudError(null);
    if (user) {
      try {
        await deleteStudySessionInCloud(user.uid, id);
      } catch {
        setCloudError('No se pudo eliminar la sesión en la nube.');
      }
    } else {
      setLocalStudySessions((prev) => prev.filter((item) => item.id !== id));
    }
    if (editingStudy?.id === id) setEditingStudy(null);
  };

  const handleDeleteJob = async (id: string) => {
    setCloudError(null);
    if (user) {
      try {
        await deleteJobLogInCloud(user.uid, id);
      } catch {
        setCloudError('No se pudo eliminar el registro de empleo en la nube.');
      }
    } else {
      setLocalJobLogs((prev) => prev.filter((item) => item.id !== id));
    }
    if (editingJob?.id === id) setEditingJob(null);
  };

  const handleEditStudy = (entry: StudySessionEntry) => {
    setEditingJob(null);
    setEditingStudy(entry);
    setActiveSection('study-log');
  };

  const handleEditJob = (entry: JobSearchEntry) => {
    setEditingStudy(null);
    setEditingJob(entry);
    setActiveSection('job-log');
  };

  const handleAddCourse = async (area: StudyArea, courseName: string): Promise<boolean> => {
    const trimmed = courseName.trim();
    if (!trimmed) return false;

    const alreadyExists = courses.some(
      (c) => c.area === area && c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (alreadyExists) return false;

    setCloudError(null);
    if (user) {
      try {
        await createCourseInCloud(user.uid, area, trimmed);
        return true;
      } catch {
        setCloudError('No se pudo guardar el curso en la nube.');
        return false;
      }
    }

    setLocalCourses((prev) => [
      ...prev,
      { id: generateLocalCourseId(), area, name: trimmed, status: 'Pendiente' },
    ]);
    return true;
  };

  const handleCycleCourseStatus = async (courseId: string, nextStatus: CourseStatus) => {
    setCloudError(null);
    if (user) {
      try {
        await updateCourseStatusInCloud(user.uid, courseId, nextStatus);
      } catch {
        setCloudError('No se pudo actualizar el estado del curso en la nube.');
      }
      return;
    }

    setLocalCourses((prev) =>
      prev.map((item) => (item.id === courseId ? { ...item, status: nextStatus } : item))
    );
  };

  const handleEditCourse = async (courseId: string, newName: string): Promise<boolean> => {
    const trimmed = newName.trim();
    if (!trimmed) return false;

    const target = courses.find((c) => c.id === courseId);
    if (!target) return false;

    if (target.name === trimmed) return true;

    const duplicate = courses.some(
      (c) =>
        c.id !== courseId &&
        c.area === target.area &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) return false;

    setCloudError(null);
    if (user) {
      try {
        await updateCourseInCloud(user.uid, courseId, trimmed);
        await renameCourseInCloudSessions(
          user.uid,
          target.area,
          target.name,
          trimmed,
          cloudStudySessions
        );
      } catch {
        setCloudError('No se pudo renombrar el curso en la nube.');
        return false;
      }
    } else {
      const oldKey = target.name.trim().toLowerCase();
      setLocalCourses((prev) =>
        prev.map((item) => (item.id === courseId ? { ...item, name: trimmed } : item))
      );
      setLocalStudySessions((prev) =>
        prev.map((s) =>
          s.area === target.area && s.course.trim().toLowerCase() === oldKey
            ? { ...s, course: trimmed }
            : s
        )
      );
    }

    setEditingStudy((prev) =>
      prev &&
      prev.area === target.area &&
      prev.course.trim().toLowerCase() === target.name.trim().toLowerCase()
        ? { ...prev, course: trimmed }
        : prev
    );
    return true;
  };

  const handleDeleteCourse = async (courseId: string): Promise<void> => {
    setCloudError(null);
    if (user) {
      try {
        await deleteCourseInCloud(user.uid, courseId);
      } catch {
        setCloudError('No se pudo eliminar el curso en la nube.');
      }
      return;
    }

    setLocalCourses((prev) => prev.filter((item) => item.id !== courseId));
  };

  const handleRestoreDefaultCourses = async (area: StudyArea): Promise<number> => {
    setCloudError(null);
    if (user) {
      try {
        return await restoreDefaultCoursesInCloud(user.uid, area, cloudCourses);
      } catch {
        setCloudError('No se pudieron restaurar los cursos sugeridos en la nube.');
        return 0;
      }
    }

    const existingKeys = new Set(
      localCourses
        .filter((c) => c.area === area)
        .map((c) => c.name.trim().toLowerCase())
    );
    const missing = OFFICIAL_COURSES_BY_AREA[area].filter(
      (seed) => !existingKeys.has(seed.name.toLowerCase())
    );
    if (missing.length === 0) return 0;

    setLocalCourses((prev) => [
      ...prev,
      ...missing.map((seed) => ({
        id: generateLocalCourseId(),
        area,
        name: seed.name,
        status: seed.initialStatus,
      })),
    ]);
    return missing.length;
  };

  const handleLoadSampleData = async () => {
    const sample = createSampleData();
    if (user) {
      setMigratingLocal(true);
      try {
        await migrateLocalDataToCloud(
          user.uid,
          user.displayName || '',
          sample.studySessions.map((s) => ({ ...s, isDemo: false })),
          sample.jobLogs.map((j) => ({ ...j, isDemo: false })),
          []
        );
      } catch {
        setCloudError('No se pudieron cargar los datos de ejemplo en la nube.');
      } finally {
        setMigratingLocal(false);
      }
      return;
    }
    setLocalStudySessions(sample.studySessions);
    setLocalJobLogs(sample.jobLogs);
  };

  const handleClearDemoData = () => {
    setLocalStudySessions((prev) => prev.filter((s) => !s.isDemo));
    setLocalJobLogs((prev) => prev.filter((j) => !j.isDemo));
  };

  const handleSwitchLogMode = (mode: LogFormMode) => {
    setEditingStudy(null);
    setEditingJob(null);
    setActiveSection(mode === 'study' ? 'study-log' : 'job-log');
  };

  const navItems: { id: ActiveSection; label: string; icon: typeof BarChart3 }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'study-log', label: 'Registro de Estudio', icon: BookOpen },
    { id: 'history', label: 'Historial', icon: History },
  ];

  const totalEntriesCount = studySessions.length + jobLogs.length;

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-800/90 bg-[#0D1526]">
        <div className="h-16 px-6 flex items-center border-b border-slate-800/90">
          <span className="font-display font-bold text-base tracking-tight text-slate-100 whitespace-nowrap">
            Bitácora Privado IM
          </span>
        </div>

        <nav aria-label="Navegación principal" className="p-4 space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  if (item.id !== 'study-log') setEditingStudy(null);
                  if (item.id !== 'job-log') setEditingJob(null);
                }}
                className={`w-full h-10 px-3 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-800/90 text-slate-100'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? item.id === 'job-log'
                        ? 'text-amber-400'
                        : 'text-sky-400'
                      : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Private Exam Course Progress Quick Readout */}
          <div className="pt-6 mt-6 border-t border-slate-800/80 px-2 space-y-3">
            <div className="text-xs font-medium text-slate-400">Avance del Privado</div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Cursos cerrados</span>
                <span className="font-mono-tabular text-slate-200">
                  {courses.filter((c) => c.status === 'Cerrado').length} / {courses.length}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#0B1120] overflow-hidden flex">
                {courses.length > 0 &&
                  STUDY_AREAS.map((area) => {
                    const closedInArea = courses.filter(
                      (c) => c.area === area && c.status === 'Cerrado'
                    ).length;
                    const widthPct = (closedInArea / courses.length) * 100;
                    if (widthPct <= 0) return null;
                    return (
                      <div
                        key={area}
                        className={`h-full ${AREA_META[area].barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    );
                  })}
              </div>
            </div>

            <div className="text-xs text-slate-500 space-y-1 pt-0.5">
              <div>
                Inicio maestría:{' '}
                <span className="font-mono-tabular text-amber-300">
                  {daysUntilISO(MILESTONE_MASTERS_START_ISO)} d
                </span>
              </div>
              <div>
                Racha activa:{' '}
                <span className="font-mono-tabular text-slate-300">
                  {streak.currentStreak} {streak.currentStreak === 1 ? 'día' : 'días'}
                </span>
              </div>
            </div>
          </div>

          {/* Secondary Utility: Job Search */}
          <div className="pt-4 mt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setEditingStudy(null);
                setEditingJob(null);
                setActiveSection('job-log');
              }}
              className={`w-full h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer ${
                activeSection === 'job-log'
                  ? 'border-slate-700 bg-slate-800/70 text-slate-100'
                  : 'border-slate-800/90 bg-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" />
              <span>Búsqueda de empleo</span>
            </button>
          </div>
        </nav>

        {/* Cloud Account Section */}
        <div className="p-4 border-t border-slate-800/90 space-y-2.5">
          {user ? (
            <>
              <div className="px-1 space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>Sincronizado en la nube</span>
                </div>
                <div className="text-xs text-slate-300 truncate">
                  {user.displayName || user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="w-full h-9 px-3 rounded-lg border border-slate-700/90 bg-[#111827] hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Cerrar sesión</span>
              </button>
            </>
          ) : (
            <>
              <div className="px-1 flex items-center gap-2 text-xs text-slate-400">
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
                <span>Solo en este navegador</span>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={!authReady || authBusy}
                className="w-full h-9 px-3 rounded-lg bg-slate-100 hover:bg-white disabled:opacity-50 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{authBusy ? 'Conectando...' : 'Sincronizar con Google'}</span>
              </button>
            </>
          )}
        </div>

        {/* Export Utilities */}
        <div className="p-4 border-t border-slate-800/90 space-y-2">
          <button
            type="button"
            onClick={() => exportEntriesToCSV(studySessions, jobLogs)}
            disabled={totalEntriesCount === 0}
            className="w-full h-9 px-3 rounded-lg border border-slate-700/90 bg-[#111827] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-200 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Exportar datos (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => exportStandaloneHTML(studySessions, jobLogs)}
            className="w-full h-9 px-3 rounded-lg border border-slate-800 bg-transparent hover:bg-slate-800/60 text-xs font-medium text-slate-400 hover:text-slate-200 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 shrink-0" />
            <span>Descargar copia .html</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/90 bg-[#0D1526]/95 sticky top-0 z-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="lg:hidden font-display font-bold text-slate-100 whitespace-nowrap shrink-0">
              Bitácora Privado IM
            </span>
            <span className="hidden lg:inline text-slate-500 whitespace-nowrap shrink-0">
              Examen Privado
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <h1 className="font-display font-semibold text-slate-100 truncate">
              {SECTION_LABELS[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingStudy(null);
                setEditingJob(null);
                setActiveSection('study-log');
              }}
              className="h-9 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva sesión</span>
            </button>
          </div>
        </header>

        {/* Mobile / Tablet Navigation Bar */}
        <div className="lg:hidden px-4 py-2.5 border-b border-slate-800/90 bg-[#0B1120] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    if (item.id !== 'study-log') setEditingStudy(null);
                    if (item.id !== 'job-log') setEditingJob(null);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingStudy(null);
                setEditingJob(null);
                setActiveSection('job-log');
              }}
              className={`px-2.5 py-1.5 rounded-md border text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'job-log'
                  ? 'border-slate-600 bg-slate-800 text-slate-100'
                  : 'border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Empleo
            </button>
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="px-2.5 py-1.5 rounded-md border border-emerald-800/80 text-xs text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Salir nube
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={!authReady || authBusy}
                className="px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Google
              </button>
            )}
            <button
              type="button"
              onClick={() => exportEntriesToCSV(studySessions, jobLogs)}
              disabled={totalEntriesCount === 0}
              className="px-2.5 py-1.5 rounded-md border border-slate-700 text-xs text-slate-300 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              CSV
            </button>
          </div>
        </div>

        {/* Viewport Container */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          {/* Cloud Sync Banners */}
          {cloudError && (
            <div
              role="alert"
              className="bg-red-950/50 border border-red-800/80 rounded-xl px-4 py-3 text-sm text-red-200"
            >
              {cloudError}
            </div>
          )}

          {syncNotice && (
            <div
              role="status"
              className="bg-emerald-950/50 border border-emerald-800/80 rounded-xl px-4 py-3 text-sm text-emerald-200"
            >
              {syncNotice}
            </div>
          )}

          {hasPendingLocalMigration && (
            <div className="bg-[#111827] border border-sky-800/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-sm text-slate-200">
                Tienes{' '}
                <strong className="font-mono-tabular text-sky-300">
                  {localRealStudyCount}
                </strong>{' '}
                {localRealStudyCount === 1 ? 'sesión de estudio' : 'sesiones de estudio'} y{' '}
                <strong className="font-mono-tabular text-amber-300">
                  {localRealJobCount}
                </strong>{' '}
                {localRealJobCount === 1 ? 'registro de empleo' : 'registros de empleo'}{' '}
                guardados localmente en este navegador. ¿Quieres subirlos a tu nube ahora?
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMigrationDismissed(true)}
                  className="h-9 px-3 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  Más tarde
                </button>
                <button
                  type="button"
                  onClick={handleMigrateLocalToCloud}
                  disabled={migratingLocal}
                  className="h-9 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{migratingLocal ? 'Subiendo...' : 'Subir a la nube'}</span>
                </button>
              </div>
            </div>
          )}

          {cloudLoading && isCloudMode ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-[#111827] border border-slate-800 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-[#111827] border border-slate-800 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <AnalyticsDashboard
                  studySessions={studySessions}
                  courses={courses}
                  streak={streak}
                  weeklyPlan={weeklyPlan}
                  areaDiagnostics={areaDiagnostics}
                  courseDiagnostics={courseDiagnostics}
                  hasDemoData={hasDemoData}
                  onCycleCourseStatus={handleCycleCourseStatus}
                  onGoToStudyLog={() => {
                    setEditingStudy(null);
                    setActiveSection('study-log');
                  }}
                  onGoToJobLog={() => {
                    setEditingStudy(null);
                    setEditingJob(null);
                    setActiveSection('job-log');
                  }}
                  onLoadSampleData={handleLoadSampleData}
                  onClearDemoData={handleClearDemoData}
                />
              )}

              {(activeSection === 'study-log' || activeSection === 'job-log') && (
                <DailyLogForm
                  mode={activeSection === 'study-log' ? 'study' : 'job'}
                  onModeChange={handleSwitchLogMode}
                  studySessions={studySessions}
                  jobLogs={jobLogs}
                  courses={courses}
                  weeklyPlan={weeklyPlan}
                  editingStudy={editingStudy}
                  editingJob={editingJob}
                  onSaveStudy={handleSaveStudy}
                  onSaveJob={handleSaveJob}
                  onCancelEdit={() => {
                    setEditingStudy(null);
                    setEditingJob(null);
                  }}
                  onSelectEditStudy={handleEditStudy}
                  onSelectEditJob={handleEditJob}
                  onAddCourse={handleAddCourse}
                  onEditCourse={handleEditCourse}
                  onDeleteCourse={handleDeleteCourse}
                  onRestoreDefaultCourses={handleRestoreDefaultCourses}
                />
              )}

              {activeSection === 'history' && (
                <HistoryTable
                  studySessions={studySessions}
                  jobLogs={jobLogs}
                  onEditStudy={handleEditStudy}
                  onDeleteStudy={handleDeleteStudy}
                  onEditJob={handleEditJob}
                  onDeleteJob={handleDeleteJob}
                  onExportCSV={() => exportEntriesToCSV(studySessions, jobLogs)}
                  onNewStudy={() => {
                    setEditingStudy(null);
                    setActiveSection('study-log');
                  }}
                  onNewJob={() => {
                    setEditingJob(null);
                    setActiveSection('job-log');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
