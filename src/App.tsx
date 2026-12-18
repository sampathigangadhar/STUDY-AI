import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  createCloudFlashcardsBatch,
  createCloudMaterial,
  createCloudQuizAttempt,
  createCloudSchedule,
  createCloudSummary,
  deleteCloudFlashcard,
  deleteCloudMaterial,
  deleteCloudSchedule,
  deleteCloudSummary,
  EMPTY_WORKSPACE,
  ensureUserRootDocument,
  fetchCloudWorkspace,
  loadLocalWorkspace,
  makeSafeId,
  SAMPLE_STUDY_MATERIAL,
  saveLocalWorkspace,
  updateCloudFlashcardMastery,
  updateCloudScheduleDays,
  type WorkspaceData,
} from './lib/storage';
import type {
  Flashcard,
  MasteryStatus,
  NavSection,
  QuizAttempt,
  ScheduleDay,
  SourceType,
  StudyMaterial,
  StudySchedule,
  StudySummary,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewDashboard } from './components/OverviewDashboard';
import { MaterialsModule } from './components/MaterialsModule';
import { SummariesModule } from './components/SummariesModule';
import { FlashcardsModule } from './components/FlashcardsModule';
import { QuizModule } from './components/QuizModule';
import { ScheduleModule } from './components/ScheduleModule';

function StudyWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [reviewQuizRequest, setReviewQuizRequest] = useState<QuizAttempt | null>(null);

  // Surface async Firestore errors to ErrorBoundary
  if (asyncError) {
    throw asyncError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setLoadingWorkspace(true);
      try {
        if (nextUser) {
          await ensureUserRootDocument(nextUser);
          const cloudData = await fetchCloudWorkspace(nextUser.uid);
          setWorkspace(cloudData);
          if (cloudData.materials.length > 0) {
            setSelectedMaterialId((prev) => prev || cloudData.materials[0].id);
          }
        } else {
          const localData = loadLocalWorkspace();
          setWorkspace(localData);
          if (localData.materials.length > 0) {
            setSelectedMaterialId((prev) => prev || localData.materials[0].id);
          }
        }
      } catch (err) {
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setLoadingWorkspace(false);
      }
    });
    return unsubscribe;
  }, []);

  const updateLocal = useCallback((updater: (prev: WorkspaceData) => WorkspaceData) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      saveLocalWorkspace(next);
      return next;
    });
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const handleSaveMaterial = async (input: {
    title: string;
    subject: string;
    sourceType: SourceType;
    fileName?: string;
    content: string;
    wordCount: number;
  }): Promise<StudyMaterial> => {
    if (user) {
      const created = await createCloudMaterial(user.uid, input);
      setWorkspace((prev) => ({
        ...prev,
        materials: [created, ...prev.materials],
      }));
      setSelectedMaterialId(created.id);
      return created;
    }

    const now = new Date().toISOString();
    const localMat: StudyMaterial = {
      id: makeSafeId('mat'),
      ownerId: 'local_student',
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    updateLocal((prev) => ({ ...prev, materials: [localMat, ...prev.materials] }));
    setSelectedMaterialId(localMat.id);
    return localMat;
  };

  const handleDeleteMaterial = async (id: string) => {
    if (user) {
      await deleteCloudMaterial(user.uid, id);
      setWorkspace((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== id),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== id),
      }));
    }
  };

  const handleSaveSummary = async (
    input: Omit<StudySummary, 'id' | 'ownerId' | 'createdAt'>,
  ): Promise<StudySummary> => {
    if (user) {
      const created = await createCloudSummary(user.uid, input);
      setWorkspace((prev) => ({ ...prev, summaries: [created, ...prev.summaries] }));
      return created;
    }

    const localSum: StudySummary = {
      id: makeSafeId('sum'),
      ownerId: 'local_student',
      ...input,
      createdAt: new Date().toISOString(),
    };
    updateLocal((prev) => ({ ...prev, summaries: [localSum, ...prev.summaries] }));
    return localSum;
  };

  const handleDeleteSummary = async (id: string) => {
    if (user) {
      await deleteCloudSummary(user.uid, id);
      setWorkspace((prev) => ({
        ...prev,
        summaries: prev.summaries.filter((s) => s.id !== id),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        summaries: prev.summaries.filter((s) => s.id !== id),
      }));
    }
  };

  const handleCreateFlashcards = async (
    cards: Array<Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Flashcard[]> => {
    if (user) {
      const created = await createCloudFlashcardsBatch(user.uid, cards);
      setWorkspace((prev) => ({ ...prev, flashcards: [...created, ...prev.flashcards] }));
      return created;
    }

    const now = new Date().toISOString();
    const created: Flashcard[] = cards.map((card) => ({
      id: makeSafeId('fc'),
      ownerId: 'local_student',
      ...card,
      createdAt: now,
      updatedAt: now,
    }));
    updateLocal((prev) => ({ ...prev, flashcards: [...created, ...prev.flashcards] }));
    return created;
  };

  const handleUpdateMastery = async (flashcardId: string, status: MasteryStatus) => {
    if (user) {
      await updateCloudFlashcardMastery(user.uid, flashcardId, status);
      setWorkspace((prev) => ({
        ...prev,
        flashcards: prev.flashcards.map((c) =>
          c.id === flashcardId ? { ...c, masteryStatus: status, updatedAt: new Date().toISOString() } : c,
        ),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        flashcards: prev.flashcards.map((c) =>
          c.id === flashcardId ? { ...c, masteryStatus: status, updatedAt: new Date().toISOString() } : c,
        ),
      }));
    }
  };

  const handleDeleteFlashcard = async (flashcardId: string) => {
    if (user) {
      await deleteCloudFlashcard(user.uid, flashcardId);
      setWorkspace((prev) => ({
        ...prev,
        flashcards: prev.flashcards.filter((c) => c.id !== flashcardId),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        flashcards: prev.flashcards.filter((c) => c.id !== flashcardId),
      }));
    }
  };

  const handleSaveQuizAttempt = async (
    input: Omit<QuizAttempt, 'id' | 'ownerId' | 'createdAt'>,
  ): Promise<QuizAttempt> => {
    if (user) {
      const created = await createCloudQuizAttempt(user.uid, input);
      setWorkspace((prev) => ({ ...prev, quizzes: [created, ...prev.quizzes] }));
      return created;
    }

    const localQuiz: QuizAttempt = {
      id: makeSafeId('quiz'),
      ownerId: 'local_student',
      ...input,
      createdAt: new Date().toISOString(),
    };
    updateLocal((prev) => ({ ...prev, quizzes: [localQuiz, ...prev.quizzes] }));
    return localQuiz;
  };

  const handleCreateSchedule = async (
    input: Omit<StudySchedule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ): Promise<StudySchedule> => {
    if (user) {
      const created = await createCloudSchedule(user.uid, input);
      setWorkspace((prev) => ({ ...prev, schedules: [created, ...prev.schedules] }));
      return created;
    }

    const now = new Date().toISOString();
    const localSched: StudySchedule = {
      id: makeSafeId('sched'),
      ownerId: 'local_student',
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    updateLocal((prev) => ({ ...prev, schedules: [localSched, ...prev.schedules] }));
    return localSched;
  };

  const handleUpdateScheduleDays = async (scheduleId: string, days: ScheduleDay[]) => {
    if (user) {
      await updateCloudScheduleDays(user.uid, scheduleId, days);
      setWorkspace((prev) => ({
        ...prev,
        schedules: prev.schedules.map((s) =>
          s.id === scheduleId ? { ...s, days, updatedAt: new Date().toISOString() } : s,
        ),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        schedules: prev.schedules.map((s) =>
          s.id === scheduleId ? { ...s, days, updatedAt: new Date().toISOString() } : s,
        ),
      }));
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (user) {
      await deleteCloudSchedule(user.uid, scheduleId);
      setWorkspace((prev) => ({
        ...prev,
        schedules: prev.schedules.filter((s) => s.id !== scheduleId),
      }));
    } else {
      updateLocal((prev) => ({
        ...prev,
        schedules: prev.schedules.filter((s) => s.id !== scheduleId),
      }));
    }
  };

  const handleLoadSampleMaterial = async () => {
    setLoadingSample(true);
    try {
      await handleSaveMaterial(SAMPLE_STUDY_MATERIAL);
      setActiveSection('materials');
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          materials: workspace.materials.length,
          summaries: workspace.summaries.length,
          flashcards: workspace.flashcards.length,
          quizzes: workspace.quizzes.length,
          schedules: workspace.schedules.length,
        }}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          materials={workspace.materials}
          selectedMaterialId={selectedMaterialId || workspace.materials[0]?.id || ''}
          onSelectMaterial={setSelectedMaterialId}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickUpload={() => setActiveSection('materials')}
        />

        <main className="flex-1 px-5 sm:px-8 py-6 max-w-[1320px] w-full mx-auto">
          {authError && (
            <div className="mb-5 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-2.5">
              {authError}
            </div>
          )}

          {loadingWorkspace ? (
            <div className="space-y-6">
              <div className="h-56 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewDashboard
                  materials={workspace.materials}
                  summaries={workspace.summaries}
                  flashcards={workspace.flashcards}
                  quizzes={workspace.quizzes}
                  schedules={workspace.schedules}
                  onNavigate={setActiveSection}
                  onLoadSample={handleLoadSampleMaterial}
                  loadingSample={loadingSample}
                  onReviewQuiz={(quiz) => {
                    setReviewQuizRequest(quiz);
                    setActiveSection('quizzes');
                  }}
                />
              )}

              {activeSection === 'materials' && (
                <MaterialsModule
                  materials={workspace.materials}
                  selectedMaterialId={selectedMaterialId || workspace.materials[0]?.id || ''}
                  onSelectMaterial={setSelectedMaterialId}
                  onSaveMaterial={handleSaveMaterial}
                  onDeleteMaterial={handleDeleteMaterial}
                  onQuickAction={(matId, target) => {
                    setSelectedMaterialId(matId);
                    setActiveSection(target);
                  }}
                />
              )}

              {activeSection === 'summaries' && (
                <SummariesModule
                  materials={workspace.materials}
                  summaries={workspace.summaries}
                  selectedMaterialId={selectedMaterialId || workspace.materials[0]?.id || ''}
                  onSelectMaterial={setSelectedMaterialId}
                  onSaveSummary={handleSaveSummary}
                  onDeleteSummary={handleDeleteSummary}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'flashcards' && (
                <FlashcardsModule
                  materials={workspace.materials}
                  flashcards={workspace.flashcards}
                  selectedMaterialId={selectedMaterialId || workspace.materials[0]?.id || ''}
                  onSelectMaterial={setSelectedMaterialId}
                  onCreateFlashcards={handleCreateFlashcards}
                  onUpdateMastery={handleUpdateMastery}
                  onDeleteFlashcard={handleDeleteFlashcard}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'quizzes' && (
                <QuizModule
                  materials={workspace.materials}
                  quizzes={workspace.quizzes}
                  selectedMaterialId={selectedMaterialId || workspace.materials[0]?.id || ''}
                  onSelectMaterial={setSelectedMaterialId}
                  onSaveQuizAttempt={handleSaveQuizAttempt}
                  initialReviewQuiz={reviewQuizRequest}
                  onClearInitialReview={() => setReviewQuizRequest(null)}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'schedule' && (
                <ScheduleModule
                  materials={workspace.materials}
                  quizzes={workspace.quizzes}
                  schedules={workspace.schedules}
                  onCreateSchedule={handleCreateSchedule}
                  onUpdateScheduleDays={handleUpdateScheduleDays}
                  onDeleteSchedule={handleDeleteSchedule}
                  onNavigate={setActiveSection}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyWorkspace />
    </ErrorBoundary>
  );
}
