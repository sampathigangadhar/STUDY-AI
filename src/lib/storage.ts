import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Flashcard,
  MasteryStatus,
  QuizAttempt,
  ScheduleDay,
  StudyMaterial,
  StudySchedule,
  StudySummary,
} from '../types';

const LOCAL_STORAGE_KEY = 'studyai_local_workspace_v1';

export interface WorkspaceData {
  materials: StudyMaterial[];
  summaries: StudySummary[];
  flashcards: Flashcard[];
  quizzes: QuizAttempt[];
  schedules: StudySchedule[];
}

export const EMPTY_WORKSPACE: WorkspaceData = {
  materials: [],
  summaries: [],
  flashcards: [],
  quizzes: [],
  schedules: [],
};

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function toIsoDate(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

function sortByCreatedDesc<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function loadLocalWorkspace(): WorkspaceData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return EMPTY_WORKSPACE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    return {
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
      summaries: Array.isArray(parsed.summaries) ? parsed.summaries : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
    };
  } catch {
    return EMPTY_WORKSPACE;
  }
}

export function saveLocalWorkspace(data: WorkspaceData): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
}

export async function ensureUserRootDocument(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120);
    const email = (user.email || 'student@studyai.local').slice(0, 254);
    const photoURL = (user.photoURL || '').slice(0, 512);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        ...(photoURL ? { photoURL } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudWorkspace(uid: string): Promise<WorkspaceData> {
  const loadCollection = async <T>(subcollection: string): Promise<T[]> => {
    const colPath = `users/${uid}/${subcollection}`;
    try {
      const q = query(collection(db, 'users', uid, subcollection), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: d.id,
          createdAt: toIsoDate(raw.createdAt),
          ...(raw.updatedAt ? { updatedAt: toIsoDate(raw.updatedAt) } : {}),
        } as T;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [materials, summaries, flashcards, quizzes, schedules] = await Promise.all([
    loadCollection<StudyMaterial>('materials'),
    loadCollection<StudySummary>('summaries'),
    loadCollection<Flashcard>('flashcards'),
    loadCollection<QuizAttempt>('quizzes'),
    loadCollection<StudySchedule>('schedules'),
  ]);

  return {
    materials: sortByCreatedDesc(materials),
    summaries: sortByCreatedDesc(summaries),
    flashcards: sortByCreatedDesc(flashcards),
    quizzes: sortByCreatedDesc(quizzes),
    schedules: sortByCreatedDesc(schedules),
  };
}

export async function createCloudMaterial(
  uid: string,
  input: Omit<StudyMaterial, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<StudyMaterial> {
  const id = makeSafeId('mat');
  const path = `users/${uid}/materials/${id}`;
  const nowIso = new Date().toISOString();

  const payload = {
    ownerId: uid,
    title: input.title.trim().slice(0, 160),
    subject: input.subject.trim().slice(0, 80),
    sourceType: input.sourceType,
    ...(input.fileName ? { fileName: input.fileName.slice(0, 180) } : {}),
    content: input.content.slice(0, 120000),
    wordCount: Math.min(Math.max(Math.round(input.wordCount), 1), 50000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'materials', id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      title: payload.title,
      subject: payload.subject,
      content: payload.content,
      wordCount: payload.wordCount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudMaterial(uid: string, materialId: string): Promise<void> {
  const path = `users/${uid}/materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudSummary(
  uid: string,
  input: Omit<StudySummary, 'id' | 'ownerId' | 'createdAt'>,
): Promise<StudySummary> {
  const id = makeSafeId('sum');
  const path = `users/${uid}/summaries/${id}`;
  const nowIso = new Date().toISOString();

  const payload = {
    ownerId: uid,
    materialId: input.materialId,
    materialTitle: input.materialTitle.slice(0, 160),
    topicOverview: input.topicOverview.slice(0, 4000),
    keyConcepts: input.keyConcepts.slice(0, 25).map((s) => String(s).slice(0, 600)),
    definitions: input.definitions.slice(0, 30),
    corePrinciples: input.corePrinciples.slice(0, 20).map((s) => String(s).slice(0, 600)),
    quickRevisionPoints: input.quickRevisionPoints.slice(0, 25).map((s) => String(s).slice(0, 600)),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'summaries', id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      createdAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudSummary(uid: string, summaryId: string): Promise<void> {
  const path = `users/${uid}/summaries/${summaryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'summaries', summaryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudFlashcardsBatch(
  uid: string,
  cards: Array<Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<Flashcard[]> {
  const path = `users/${uid}/flashcards`;
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  const created: Flashcard[] = [];

  try {
    for (const card of cards.slice(0, 25)) {
      const id = makeSafeId('fc');
      const ref = doc(db, 'users', uid, 'flashcards', id);
      const payload = {
        ownerId: uid,
        materialId: card.materialId,
        materialTitle: card.materialTitle.slice(0, 160),
        question: card.question.slice(0, 1000),
        answer: card.answer.slice(0, 2000),
        topic: card.topic.slice(0, 100),
        difficulty: card.difficulty,
        masteryStatus: card.masteryStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
      created.push({
        ...card,
        id,
        ownerId: uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudFlashcardMastery(
  uid: string,
  flashcardId: string,
  masteryStatus: MasteryStatus,
): Promise<void> {
  const path = `users/${uid}/flashcards/${flashcardId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', flashcardId), {
      masteryStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudFlashcard(uid: string, flashcardId: string): Promise<void> {
  const path = `users/${uid}/flashcards/${flashcardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcards', flashcardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudQuizAttempt(
  uid: string,
  input: Omit<QuizAttempt, 'id' | 'ownerId' | 'createdAt'>,
): Promise<QuizAttempt> {
  const id = makeSafeId('quiz');
  const path = `users/${uid}/quizzes/${id}`;
  const nowIso = new Date().toISOString();

  const payload = {
    ownerId: uid,
    materialId: input.materialId,
    materialTitle: input.materialTitle.slice(0, 160),
    format: input.format,
    questionCount: input.questionCount,
    correctCount: input.correctCount,
    score: input.score,
    weakTopics: input.weakTopics.slice(0, 20),
    questions: input.questions.slice(0, 25),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'quizzes', id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      createdAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCloudSchedule(
  uid: string,
  input: Omit<StudySchedule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<StudySchedule> {
  const id = makeSafeId('sched');
  const path = `users/${uid}/schedules/${id}`;
  const nowIso = new Date().toISOString();

  const payload = {
    ownerId: uid,
    title: input.title.slice(0, 160),
    ...(input.examDate ? { examDate: input.examDate.slice(0, 32) } : {}),
    weakTopics: input.weakTopics.slice(0, 20),
    days: input.days.slice(0, 14),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'schedules', id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudScheduleDays(
  uid: string,
  scheduleId: string,
  days: ScheduleDay[],
): Promise<void> {
  const path = `users/${uid}/schedules/${scheduleId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'schedules', scheduleId), {
      days: days.slice(0, 14),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudSchedule(uid: string, scheduleId: string): Promise<void> {
  const path = `users/${uid}/schedules/${scheduleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'schedules', scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const SAMPLE_STUDY_MATERIAL: Omit<StudyMaterial, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
  title: 'Distributed Systems & Consensus Fundamentals',
  subject: 'Computer Science',
  sourceType: 'paste',
  content: `Distributed Systems Architecture and Fault-Tolerant Consensus

1. Core Challenges in Distributed Systems
A distributed system consists of independent computing nodes that communicate over an asynchronous network to achieve a common goal. Unlike single-machine systems, distributed systems lack a shared global clock and must handle partial failures where individual nodes crash or network partitions isolate subsets of nodes.

2. The CAP Theorem and Trade-offs
Proposed by Eric Brewer, the CAP theorem states that a distributed data store can simultaneously provide at most two of three guarantees during a network partition:
- Consistency (Linearizability): Every read receives the most recent write or an error.
- Availability: Every request receives a non-error response, without guaranteeing it contains the most recent write.
- Partition Tolerance: The system continues to operate despite arbitrary message loss or delay between nodes.
Because network partitions (P) are unavoidable in real networks, distributed databases must choose between CP (Consistency over Availability, e.g., etcd, ZooKeeper) and AP (Availability over Consistency, e.g., DynamoDB, Cassandra with tunable consistency).

3. Raft Consensus Algorithm
Raft was designed as an understandable alternative to Paxos for managing a replicated log across a cluster of servers. Raft decomposes consensus into three sub-problems:
- Leader Election: Nodes operate in one of three states: Leader, Follower, or Candidate. If a follower receives no heartbeat within its randomized election timeout (typically 150-300ms), it transitions to Candidate, increments the current term, votes for itself, and sends RequestVote RPCs. A candidate wins if it receives votes from a majority (quorum) of nodes.
- Log Replication: All client writes go through the Leader. The Leader appends the command to its log and sends AppendEntries RPCs to followers. Once a majority of followers replicate the entry, the entry is considered committed and applied to the state machine.
- Safety Invariants: Raft guarantees that if any server has applied a log entry at a given index to its state machine, no other server will apply a different command for that same index (State Machine Safety).

4. Replication Strategies and Consistency Models
- Single-Leader Replication: Simplifies conflict resolution since all writes serialize through one node, though read replicas may serve stale data (eventual consistency).
- Multi-Leader Replication: Improves write latency across geographic regions, but introduces write conflicts requiring strategies such as Last-Write-Wins (LWW) or Conflict-Free Replicated Data Types (CRDTs).
- Quorum Reads and Writes: With N replicas, write quorum W, and read quorum R, strict overlap occurs whenever W + R > N, ensuring at least one node in a read quorum holds the latest acknowledged write.

5. Lamport Clocks and Vector Clocks
Because physical wall-clock synchronization (NTP) suffers from clock drift, logical clocks establish causal ordering (happens-before relation, denoted a -> b). Lamport timestamps provide a total order consistent with causality, while Vector Clocks maintain an array of counters per node to detect both causal precedence and concurrent conflicting updates.`,
  wordCount: 446,
};
