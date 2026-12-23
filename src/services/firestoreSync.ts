import {
  Timestamp,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  COURSE_STATUS_ORDER,
  CourseItem,
  CourseStatus,
  JobSearchEntry,
  OFFICIAL_COURSES_BY_AREA,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { getTodayISO } from '../utils/analytics';

// Blueprint-synchronized validation constants
const MAX_ID_LEN = 128;
const MAX_DISPLAY_NAME_LEN = 120;
const MAX_COURSE_LEN = 160;
const MAX_TOPICS_LEN = 400;
const MAX_NOTES_LEN = 2000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Legacy v2 textbook placeholders to cleanly replace during one-time migration to the 23 official courses
const LEGACY_V2_PLACEHOLDER_NAMES = new Set(
  [
    'Shigley — Diseño en Ingeniería Mecánica',
    'Mecánica de Materiales (Hibbeler / Beer)',
    'Elementos de Máquinas y Transmisiones',
    'Análisis de Esfuerzos y Teorías de Falla',
    'Estática y Dinámica de Mecanismos',
    'Vibraciones Mecánicas',
    'Termodinámica (Çengel & Boles)',
    'Mecánica de Fluidos (White / Mott)',
    'Transferencia de Calor (Incropera / Çengel)',
    'Ciclos de Potencia y Refrigeración',
    'Turbomáquinas y Sistemas Hidráulicos',
    'Eficiencia y Auditoría Energética',
    'Manufactura Moderna (Groover)',
    'Ciencia e Ingeniería de Materiales (Callister)',
    'Procesos de Maquinado y CNC',
    'Fundición, Conformado y Soldadura',
    'Metrología, Tolerancias y Control de Calidad',
    'Tratamientos Térmicos y Metalurgia',
  ].map((s) => s.toLowerCase())
);

function clampString(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number(value) || 0);
  return Math.min(max, Math.max(min, n));
}

function clampNumber(value: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  // Preserve 4 decimal places so exact minutes (1/60) round-trip without drift
  return Math.min(max, Math.max(min, Math.round(n * 10000) / 10000));
}

function sanitizeArea(area: StudyArea | string): StudyArea {
  if (area === 'Conservación de Energía') {
    return 'Conversión de Energía';
  }
  return (STUDY_AREAS as readonly string[]).includes(area)
    ? (area as StudyArea)
    : 'Conversión de Energía';
}

function sanitizeCourseStatus(status: unknown): CourseStatus {
  if (typeof status === 'string' && (COURSE_STATUS_ORDER as readonly string[]).includes(status)) {
    return status as CourseStatus;
  }
  return 'Pendiente';
}

function sanitizeDate(dateStr: string): string {
  return VALID_DATE_REGEX.test(dateStr) ? dateStr : getTodayISO();
}

export function generateSafeDocId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `${prefix}_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`
      : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, MAX_ID_LEN);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : `${prefix}_${Date.now()}`;
}

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function sortCourses(items: CourseItem[]): CourseItem[] {
  const areaOrder = (area: StudyArea) => STUDY_AREAS.indexOf(area);
  const officialOrder = (area: StudyArea, name: string) => {
    const idx = OFFICIAL_COURSES_BY_AREA[area].findIndex(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    return idx === -1 ? 999 : idx;
  };
  return [...items].sort((a, b) => {
    const areaDiff = areaOrder(a.area) - areaOrder(b.area);
    if (areaDiff !== 0) return areaDiff;
    const defDiff = officialOrder(a.area, a.name) - officialOrder(b.area, b.name);
    if (defDiff !== 0) return defDiff;
    return a.name.localeCompare(b.name, 'es');
  });
}

/**
 * Ensures the Master Gate parent document `/users/{uid}` exists before subcollection writes,
 * and seeds the 23 official private-exam courses with their initial statuses once per account.
 */
export async function ensureUserWorkspace(
  uid: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeName = clampString(displayName, MAX_DISPLAY_NAME_LEN);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const batch = writeBatch(db);
      batch.set(ref, {
        uid,
        displayName: safeName,
        coursesSeeded: true,
        officialCoursesV3Seeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const area of STUDY_AREAS) {
        for (const seed of OFFICIAL_COURSES_BY_AREA[area]) {
          const courseId = generateSafeDocId('course');
          batch.set(doc(db, 'users', uid, 'customCourses', courseId), {
            uid,
            area,
            name: seed.name,
            status: seed.initialStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      return;
    }

    const data = snap.data();
    const needsOfficialSeed = data.officialCoursesV3Seeded !== true;
    const needsNameUpdate = Boolean(safeName && data.displayName !== safeName);

    if (needsOfficialSeed) {
      const existingSnap = await getDocs(
        query(collection(db, 'users', uid, 'customCourses'), where('uid', '==', uid))
      );

      const batch = writeBatch(db);
      const keptKeys = new Set<string>();

      for (const docSnap of existingSnap.docs) {
        const d = docSnap.data();
        const area = sanitizeArea(String(d.area ?? ''));
        const name = clampString(String(d.name ?? ''), MAX_COURSE_LEN);
        if (LEGACY_V2_PLACEHOLDER_NAMES.has(name.toLowerCase())) {
          batch.delete(docSnap.ref);
        } else if (name) {
          keptKeys.add(`${area}::${name.toLowerCase()}`);
        }
      }

      const userUpdate: Record<string, unknown> = {
        coursesSeeded: true,
        officialCoursesV3Seeded: true,
        updatedAt: serverTimestamp(),
      };
      if (needsNameUpdate) {
        userUpdate.displayName = safeName;
      }
      batch.update(ref, userUpdate);

      for (const area of STUDY_AREAS) {
        for (const seed of OFFICIAL_COURSES_BY_AREA[area]) {
          const key = `${area}::${seed.name.toLowerCase()}`;
          if (keptKeys.has(key)) continue;
          const courseId = generateSafeDocId('course');
          batch.set(doc(db, 'users', uid, 'customCourses', courseId), {
            uid,
            area,
            name: seed.name,
            status: seed.initialStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } else if (needsNameUpdate) {
      await updateDoc(ref, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudSubscriptionCallbacks {
  onStudySessions: (sessions: StudySessionEntry[]) => void;
  onJobLogs: (logs: JobSearchEntry[]) => void;
  onCourses: (courses: CourseItem[]) => void;
  onError: (error: Error) => void;
}

/**
 * Attaches real-time Firestore listeners for the authenticated user's private subcollections.
 * Every query explicitly includes `where('uid', '==', uid)` to satisfy Pillar 8 list rules.
 */
export function subscribeToUserData(
  uid: string,
  callbacks: CloudSubscriptionCallbacks
): Unsubscribe {
  const studyPath = `users/${uid}/studySessions`;
  const jobPath = `users/${uid}/jobLogs`;
  const coursesPath = `users/${uid}/customCourses`;

  const unsubStudy = onSnapshot(
    query(collection(db, 'users', uid, 'studySessions'), where('uid', '==', uid)),
    (snapshot) => {
      const items: StudySessionEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: sanitizeDate(String(d.date ?? '')),
          sessionNumber: clampInt(Number(d.sessionNumber ?? 1), 1, 20),
          area: sanitizeArea(String(d.area ?? '')),
          course: clampString(String(d.course ?? ''), MAX_COURSE_LEN),
          topics: clampString(String(d.topics ?? ''), MAX_TOPICS_LEN),
          studyHours: clampNumber(Number(d.studyHours ?? 0), 0, 24),
          soloExercises: clampInt(Number(d.soloExercises ?? 0), 0, 500),
          guidedExercises: clampInt(Number(d.guidedExercises ?? 0), 0, 500),
          oralDefenseRounds: clampInt(Number(d.oralDefenseRounds ?? 0), 0, 100),
          oralQuestionsPerRound: clampInt(Number(d.oralQuestionsPerRound ?? 0), 0, 200),
          notes: clampString(String(d.notes ?? ''), MAX_NOTES_LEN),
          createdAt: toIsoTimestamp(d.createdAt),
          isDemo: false,
        };
      });
      callbacks.onStudySessions(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, studyPath);
      } catch (err) {
        callbacks.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  );

  const unsubJobs = onSnapshot(
    query(collection(db, 'users', uid, 'jobLogs'), where('uid', '==', uid)),
    (snapshot) => {
      const items: JobSearchEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: sanitizeDate(String(d.date ?? '')),
          jobSearchHours: clampNumber(Number(d.jobSearchHours ?? 0), 0, 24),
          jobApplications: clampInt(Number(d.jobApplications ?? 0), 0, 500),
          notes: clampString(String(d.notes ?? ''), MAX_NOTES_LEN),
          createdAt: toIsoTimestamp(d.createdAt),
          isDemo: false,
        };
      });
      callbacks.onJobLogs(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, jobPath);
      } catch (err) {
        callbacks.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  );

  const unsubCourses = onSnapshot(
    query(collection(db, 'users', uid, 'customCourses'), where('uid', '==', uid)),
    (snapshot) => {
      const items: CourseItem[] = [];
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const area = sanitizeArea(String(d.area ?? ''));
        const name = clampString(String(d.name ?? ''), MAX_COURSE_LEN);
        if (!name) continue;
        items.push({
          id: docSnap.id,
          area,
          name,
          status: sanitizeCourseStatus(d.status),
        });
      }
      callbacks.onCourses(sortCourses(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, coursesPath);
      } catch (err) {
        callbacks.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  );

  return () => {
    unsubStudy();
    unsubJobs();
    unsubCourses();
  };
}

export async function createStudySessionInCloud(
  uid: string,
  payload: Omit<StudySessionEntry, 'id' | 'createdAt' | 'isDemo'>
): Promise<string> {
  const id = generateSafeDocId('study');
  const path = `users/${uid}/studySessions/${id}`;
  const course = clampString(payload.course, MAX_COURSE_LEN) || 'Curso general';

  try {
    await setDoc(doc(db, 'users', uid, 'studySessions', id), {
      uid,
      date: sanitizeDate(payload.date),
      sessionNumber: clampInt(payload.sessionNumber, 1, 20),
      area: sanitizeArea(payload.area),
      course,
      topics: clampString(payload.topics, MAX_TOPICS_LEN),
      studyHours: clampNumber(payload.studyHours, 0, 24),
      soloExercises: clampInt(payload.soloExercises, 0, 500),
      guidedExercises: clampInt(payload.guidedExercises, 0, 500),
      oralDefenseRounds: clampInt(payload.oralDefenseRounds ?? 0, 0, 100),
      oralQuestionsPerRound: clampInt(payload.oralQuestionsPerRound ?? 0, 0, 200),
      notes: clampString(payload.notes, MAX_NOTES_LEN),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudySessionInCloud(
  uid: string,
  id: string,
  payload: Omit<StudySessionEntry, 'id' | 'createdAt' | 'isDemo'>
): Promise<void> {
  const path = `users/${uid}/studySessions/${id}`;
  const course = clampString(payload.course, MAX_COURSE_LEN) || 'Curso general';

  try {
    await updateDoc(doc(db, 'users', uid, 'studySessions', id), {
      date: sanitizeDate(payload.date),
      sessionNumber: clampInt(payload.sessionNumber, 1, 20),
      area: sanitizeArea(payload.area),
      course,
      topics: clampString(payload.topics, MAX_TOPICS_LEN),
      studyHours: clampNumber(payload.studyHours, 0, 24),
      soloExercises: clampInt(payload.soloExercises, 0, 500),
      guidedExercises: clampInt(payload.guidedExercises, 0, 500),
      oralDefenseRounds: clampInt(payload.oralDefenseRounds ?? 0, 0, 100),
      oralQuestionsPerRound: clampInt(payload.oralQuestionsPerRound ?? 0, 0, 200),
      notes: clampString(payload.notes, MAX_NOTES_LEN),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudySessionInCloud(
  uid: string,
  id: string
): Promise<void> {
  const path = `users/${uid}/studySessions/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studySessions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createJobLogInCloud(
  uid: string,
  payload: Omit<JobSearchEntry, 'id' | 'createdAt' | 'isDemo'>
): Promise<string> {
  const id = generateSafeDocId('job');
  const path = `users/${uid}/jobLogs/${id}`;

  try {
    await setDoc(doc(db, 'users', uid, 'jobLogs', id), {
      uid,
      date: sanitizeDate(payload.date),
      jobSearchHours: clampNumber(payload.jobSearchHours, 0, 24),
      jobApplications: clampInt(payload.jobApplications, 0, 500),
      notes: clampString(payload.notes, MAX_NOTES_LEN),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJobLogInCloud(
  uid: string,
  id: string,
  payload: Omit<JobSearchEntry, 'id' | 'createdAt' | 'isDemo'>
): Promise<void> {
  const path = `users/${uid}/jobLogs/${id}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'jobLogs', id), {
      date: sanitizeDate(payload.date),
      jobSearchHours: clampNumber(payload.jobSearchHours, 0, 24),
      jobApplications: clampInt(payload.jobApplications, 0, 500),
      notes: clampString(payload.notes, MAX_NOTES_LEN),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJobLogInCloud(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/jobLogs/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'jobLogs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCourseInCloud(
  uid: string,
  area: StudyArea,
  courseName: string,
  status: CourseStatus = 'Pendiente'
): Promise<string | null> {
  const safeName = clampString(courseName, MAX_COURSE_LEN);
  if (!safeName) return null;

  const id = generateSafeDocId('course');
  const path = `users/${uid}/customCourses/${id}`;

  try {
    await setDoc(doc(db, 'users', uid, 'customCourses', id), {
      uid,
      area: sanitizeArea(area),
      name: safeName,
      status: sanitizeCourseStatus(status),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourseInCloud(
  uid: string,
  courseId: string,
  newName: string
): Promise<void> {
  const safeName = clampString(newName, MAX_COURSE_LEN);
  if (!safeName) return;

  const path = `users/${uid}/customCourses/${courseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'customCourses', courseId), {
      name: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCourseStatusInCloud(
  uid: string,
  courseId: string,
  status: CourseStatus
): Promise<void> {
  const path = `users/${uid}/customCourses/${courseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'customCourses', courseId), {
      status: sanitizeCourseStatus(status),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourseInCloud(
  uid: string,
  courseId: string
): Promise<void> {
  const path = `users/${uid}/customCourses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customCourses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function renameCourseInCloudSessions(
  uid: string,
  area: StudyArea,
  oldName: string,
  newName: string,
  sessions: StudySessionEntry[]
): Promise<void> {
  const safeNewName = clampString(newName, MAX_COURSE_LEN);
  const oldKey = oldName.trim().toLowerCase();
  if (!safeNewName || !oldKey) return;

  const matching = sessions.filter(
    (s) => s.area === area && s.course.trim().toLowerCase() === oldKey
  );
  if (matching.length === 0) return;

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < matching.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const s of matching.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, 'users', uid, 'studySessions', s.id), {
          course: safeNewName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/studySessions`);
  }
}

export async function restoreDefaultCoursesInCloud(
  uid: string,
  area: StudyArea,
  existingCourses: CourseItem[]
): Promise<number> {
  const safeArea = sanitizeArea(area);
  const existingKeys = new Set(
    existingCourses
      .filter((c) => c.area === safeArea)
      .map((c) => c.name.trim().toLowerCase())
  );

  const missing = OFFICIAL_COURSES_BY_AREA[safeArea].filter(
    (seed) => !existingKeys.has(seed.name.toLowerCase())
  );
  if (missing.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const seed of missing) {
      const id = generateSafeDocId('course');
      batch.set(doc(db, 'users', uid, 'customCourses', id), {
        uid,
        area: safeArea,
        name: seed.name,
        status: seed.initialStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/customCourses`);
  }
}

/**
 * Uploads local study sessions, job logs, and non-duplicate local courses into the
 * authenticated user's Firestore workspace in chunked atomic batches.
 */
export async function migrateLocalDataToCloud(
  uid: string,
  displayName: string,
  localStudy: StudySessionEntry[],
  localJobs: JobSearchEntry[],
  localCourses: CourseItem[]
): Promise<number> {
  await ensureUserWorkspace(uid, displayName);

  type QueuedWrite = {
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
  };

  const writes: QueuedWrite[] = [];

  for (const s of localStudy) {
    if (s.isDemo) continue;
    const id = generateSafeDocId('study');
    writes.push({
      ref: doc(db, 'users', uid, 'studySessions', id),
      data: {
        uid,
        date: sanitizeDate(s.date),
        sessionNumber: clampInt(s.sessionNumber, 1, 20),
        area: sanitizeArea(s.area),
        course: clampString(s.course, MAX_COURSE_LEN) || 'Curso general',
        topics: clampString(s.topics, MAX_TOPICS_LEN),
        studyHours: clampNumber(s.studyHours, 0, 24),
        soloExercises: clampInt(s.soloExercises, 0, 500),
        guidedExercises: clampInt(s.guidedExercises, 0, 500),
        oralDefenseRounds: clampInt(s.oralDefenseRounds ?? 0, 0, 100),
        oralQuestionsPerRound: clampInt(s.oralQuestionsPerRound ?? 0, 0, 200),
        notes: clampString(s.notes, MAX_NOTES_LEN),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const j of localJobs) {
    if (j.isDemo) continue;
    const id = generateSafeDocId('job');
    writes.push({
      ref: doc(db, 'users', uid, 'jobLogs', id),
      data: {
        uid,
        date: sanitizeDate(j.date),
        jobSearchHours: clampNumber(j.jobSearchHours, 0, 24),
        jobApplications: clampInt(j.jobApplications, 0, 500),
        notes: clampString(j.notes, MAX_NOTES_LEN),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  if (localCourses.length > 0) {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'customCourses'), where('uid', '==', uid))
    );
    const existingKeys = new Set<string>();
    for (const docSnap of existingSnap.docs) {
      const d = docSnap.data();
      const area = sanitizeArea(String(d.area ?? ''));
      const name = clampString(String(d.name ?? ''), MAX_COURSE_LEN);
      if (name) existingKeys.add(`${area}::${name.toLowerCase()}`);
    }

    for (const item of localCourses) {
      const area = sanitizeArea(item.area);
      const safeName = clampString(item.name, MAX_COURSE_LEN);
      if (!safeName) continue;
      const key = `${area}::${safeName.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      const id = generateSafeDocId('course');
      writes.push({
        ref: doc(db, 'users', uid, 'customCourses', id),
        data: {
          uid,
          area,
          name: safeName,
          status: sanitizeCourseStatus(item.status),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const item of writes.slice(i, i + CHUNK_SIZE)) {
        batch.set(item.ref, item.data);
      }
      await batch.commit();
    }
    return writes.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
