export type Subject =
  | 'chinese'
  | 'math'
  | 'english'
  | 'physics'
  | 'chemistry'
  | 'history'
  | 'politics';

export type QuestionType = 'choice' | 'blank' | 'open' | 'long';

export type Grade = 'right' | 'half' | 'wrong' | 'skip';

export type PracticeMode = 'path' | 'practice' | 'review' | 'mistakes' | 'write' | 'random' | 'exam';

export type InputMethod = 'type' | 'write' | 'pen';

export interface PaperMeta {
  id: string;
  subject: Subject;
  subjectCn: string;
  subjectName: string;
  color: string;
  year: number;
  title: string;
  fullScore: number;
  durationMin: number;
  count: number;
  incomplete?: boolean;
  expectedCount?: number | null;
  choiceCount?: number;
  withAnswer: number;
  contexts?: number;
  pages?: number;
  sections?: string[];
}

export interface OptionItem {
  k: string;
  md: string;
  html?: string;
}

export interface Question {
  id: string;
  no: number;
  type: QuestionType;
  score: number | null;
  section?: string;
  stem: string;
  stemHtml?: string;
  options: OptionItem[];
  answer?: string;
  answerHtml?: string;
  answerKey?: string | null;
  multi?: boolean;
  analysis?: string;
  analysisHtml?: string;
  tags?: string[];
  contextId?: string | null;
}

export interface ContextBlock {
  id: string;
  title?: string;
  md?: string;
  html: string;
}

export interface PageScan {
  page: number;
  url: string;
}

export interface Paper {
  id: string;
  subject: Subject;
  subjectCn: string;
  subjectName: string;
  color: string;
  year: number;
  title: string;
  fullScore: number;
  durationMin: number;
  incomplete?: boolean;
  expectedCount?: number | null;
  contexts: ContextBlock[];
  questions: Question[];
  pages?: PageScan[];
  answerPages?: PageScan[];
}

export interface QuestionMeta {
  id: string;
  p: string;
  s: Subject;
  y: number;
  no: number;
  t: QuestionType;
  a: number;
  g?: string[];
}

export interface TagCount {
  name: string;
  count: number;
}

export interface LoadedQuestion {
  q: Question;
  paper: Paper;
  context?: ContextBlock;
}

export interface SrsCard {
  seen: number;
  right: number;
  wrong: number;
  half: number;
  last: Grade;
  lastAt: number;
  ease: number;
  interval: number;
  reps: number;
  due: number;
  subject: Subject;
  paperId: string;
  tag?: string;
}

export interface AttemptRecord {
  id: string;
  s: Subject;
  p: string;
  g: Grade;
  m: PracticeMode;
  ms: number;
  ts: number;
  tag?: string;
}

export interface ExamRecord {
  pid: string;
  s: Subject;
  ts: number;
  score: number;
  total: number;
  durationSec: number;
  rightCount: number;
  halfCount: number;
  wrongCount: number;
}

export interface UserSettings {
  examDate: string;
  dailyGoal: number;
  theme: 'light' | 'dark' | 'system';
  quickChoiceSubmit: boolean;
  pomodoroEnabled: boolean;
  pomodoroFocusMin: number;
  pomodoroBreakMin: number;
  autoCheckUpdate: boolean;
  customUpdateMirror: string;
}

export interface UserState {
  version: number;
  cards: Record<string, SrsCard>;
  attempts: AttemptRecord[];
  bookmarks: Record<string, number>;
  mastery: Record<string, number>;
  xpTotal: number;
  xpByDay: Record<string, number>;
  exams: ExamRecord[];
  lastVisited: { pid: string; qid: string; ts: number } | null;
  settings: UserSettings;
}

export interface SubjectInfo {
  key: Subject;
  name: string;
  short: string;
  color: string;
  fullScore: number;
  examMinutes: number;
}
