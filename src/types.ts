export type NavSection =
  | 'overview'
  | 'materials'
  | 'summaries'
  | 'flashcards'
  | 'quizzes'
  | 'schedule';

export type SourceType = 'pdf' | 'docx' | 'txt' | 'paste';
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type MasteryStatus = 'new' | 'review' | 'mastered';
export type QuizFormat = 'MCQ' | 'True/False' | 'Short Answer' | 'Mixed';

export interface StudyMaterial {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  sourceType: SourceType;
  fileName?: string;
  content: string;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SummaryDefinition {
  term: string;
  definition: string;
}

export interface StudySummary {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  topicOverview: string;
  keyConcepts: string[];
  definitions: SummaryDefinition[];
  corePrinciples: string[];
  quickRevisionPoints: string[];
  createdAt: string;
}

export interface Flashcard {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  question: string;
  answer: string;
  topic: string;
  difficulty: DifficultyLevel;
  masteryStatus: MasteryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'MCQ' | 'True/False' | 'Short Answer';
  topic: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  userAnswer?: string;
  isCorrect?: boolean;
  feedback?: string;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  materialId: string;
  materialTitle: string;
  format: QuizFormat;
  questionCount: number;
  correctCount: number;
  score: number;
  weakTopics: string[];
  questions: QuizQuestion[];
  createdAt: string;
}

export interface ScheduleTask {
  id: string;
  description: string;
  completed: boolean;
}

export interface ScheduleDay {
  dayNumber: number;
  dayLabel: string;
  focusTopic: string;
  priority: 'High' | 'Medium' | 'Review';
  durationMinutes: number;
  tasks: ScheduleTask[];
}

export interface StudySchedule {
  id: string;
  ownerId: string;
  title: string;
  examDate?: string;
  weakTopics: string[];
  days: ScheduleDay[];
  createdAt: string;
  updatedAt: string;
}
