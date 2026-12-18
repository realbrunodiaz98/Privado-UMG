import {
  Timestamp,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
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
  JobSearchEntry,
  STUDY_AREAS,
  StudyArea,
  StudySessionEntry,
} from '../types/study';
import { getTodayISO } from '../utils/analytics';
import { CustomCoursesMap } from '../utils/storage';

// Blueprint-synchronized validation constants
const MAX_ID_LEN = 128;
const MAX_DISPLAY_NAME_LEN = 120;
const MAX_COURSE_LEN = 160;
const MAX_TOPICS_LEN = 400;
const MAX_NOTES_LEN = 2000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function sanitizeArea(area: StudyArea | string): StudyArea {
  if (area === 'Conservación de Energía') {
    return 'Conversión de Energía';
  }
  return (STUDY_AREAS as readonly string[]).includes(area)
    ? (area as StudyArea)
    : 'Diseño Mecánico';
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

/**
 * Ensures the Master Gate parent document `/users/{uid}` exists before subcollection writes.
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
      await setDoc(ref, {
        uid,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (safeName && snap.data().displayName !== safeName) {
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
  onCustomCourses: (courses: CustomCoursesMap) => void;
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
      const map: CustomCoursesMap = {
        'Diseño Mecánico': [],
        'Conversión de Energía': [],
        'Procesos de Fabricación': [],
      };
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const area = sanitizeArea(String(d.area ?? ''));
        const name = clampString(String(d.name ?? ''), MAX_COURSE_LEN);
        if (name && !map[area].some((c) => c.toLowerCase() === name.toLowerCase())) {
          map[area].push(name);
        }
      }
      callbacks.onCustomCourses(map);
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

export async function createCustomCourseInCloud(
  uid: string,
  area: StudyArea,
  courseName: string
): Promise<void> {
  const safeName = clampString(courseName, MAX_COURSE_LEN);
  if (!safeName) return;

  const id = generateSafeDocId('course');
  const path = `users/${uid}/customCourses/${id}`;

  try {
    await setDoc(doc(db, 'users', uid, 'customCourses', id), {
      uid,
      area: sanitizeArea(area),
      name: safeName,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Uploads local study sessions, job logs, and custom courses into the authenticated user's
 * Firestore workspace in chunked atomic batches.
 */
export async function migrateLocalDataToCloud(
  uid: string,
  displayName: string,
  localStudy: StudySessionEntry[],
  localJobs: JobSearchEntry[],
  localCourses: CustomCoursesMap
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

  for (const area of STUDY_AREAS) {
    for (const name of localCourses[area] ?? []) {
      const safeName = clampString(name, MAX_COURSE_LEN);
      if (!safeName) continue;
      const id = generateSafeDocId('course');
      writes.push({
        ref: doc(db, 'users', uid, 'customCourses', id),
        data: {
          uid,
          area,
          name: safeName,
          createdAt: serverTimestamp(),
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
