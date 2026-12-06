// Hand-written mirrors of backend/models/learntrace.py — keep both in sync in the same edit.

export type Role = "student" | "teacher";
export type Signal = "green" | "yellow" | "red";
export type MapState = Signal | "not started";
export type EnrollmentStatus = "enrolled" | "watching" | "testing" | "submitted" | "completed" | "terminated";
export type FlagType =
  | "tab_switch"
  | "window_blur"
  | "fullscreen_exit"
  | "no_face"
  | "multiple_faces"
  | "camera_off"
  | "paste_attempt"
  | "looked_away";
export type Review = "pending" | "genuine" | "false_alarm";
export type AltStatus = "none" | "requested" | "approved" | "declined";
export type NextAction = "next_topic" | "retest" | "rewatch" | "revise_prerequisite" | "all_done" | "teacher_review" | "terminated";
export type TestMode = "integrity" | "alternative";
export type AttemptStatus = "in_progress" | "submitted" | "terminated" | "reviewed";
export type ReviewDecision = "approved" | "retry";

export interface Profile {
  uid: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string | null;
  photoURL: string | null;
  xp: number;
  level: string;
  streak: number;
  lastActiveDate: string | null;
  badges: string[];
}

export interface ProfileCreate {
  name: string;
  role: Role;
}

export interface Health {
  status: string;
  database: boolean;
}

export interface TopicRef {
  id: string;
  title: string;
  state: MapState;
}

export interface MapNode {
  id: string;
  title: string;
  subject: string;
  order: number;
  prerequisites: string[];
  state: MapState;
  unlocked: boolean;
  mastered: boolean;
  weakPrerequisiteId: string | null;
}

export interface KnowledgeMapData {
  nodes: MapNode[];
  reviseFirstIds: string[];
}

export interface WatchedRange {
  start: number;
  end: number;
}

export interface VideoProgress {
  topicId: string;
  watchedSeconds: number;
  lastPosition: number;
  percentWatched: number;
  watchedRanges: WatchedRange[];
  completed: boolean;
  videoSkipped: boolean;
  updatedAt: string | null;
}

export interface TopicSummary {
  id: string;
  title: string;
  subject: string;
  order: number;
  prerequisites: string[];
  prerequisiteTitles: string[];
  isPlaceholder: boolean;
  durationSec: number | null;
  unlocked: boolean;
  enrolled: boolean;
  status: EnrollmentStatus | null;
  state: MapState;
  percentWatched: number;
  retryCount: number;
  attemptsCount: number;
  videoSkipped: boolean;
  weakPrerequisite: TopicRef | null;
}

export interface StudentStats {
  total: number;
  mastered: number;
  inProgress: number;
  attempts: number;
}

export interface StudentDashboard {
  topics: TopicSummary[];
  map: KnowledgeMapData;
  stats: StudentStats;
  rewards: RewardSummary;
  leaderboard: LeaderboardEntry[];
}

export interface RewardSummary {
  xp: number;
  level: string;
  nextLevel: string | null;
  nextLevelXp: number | null;
  progressPercent: number;
  streak: number;
  badges: string[];
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  xp: number;
  level: string;
  isCurrentUser: boolean;
}

export interface LatestAttempt {
  id: string;
  attemptNo: number;
  signal: Signal;
  score: number;
  createdAt: string | null;
}

export interface TopicDetail {
  summary: TopicSummary;
  videoId: string;
  keyPoints: string[];
  progress: VideoProgress | null;
  latestAttempt: LatestAttempt | null;
  canTakeTest: boolean;
  testBlockedReason: string | null;
  mustRewatch: boolean;
  needsHelp: boolean;
  altTestStatus: AltStatus;
  inProgressAttemptId: string | null;
  underReview: boolean;
}

export interface ProgressUpdate {
  segments: WatchedRange[];
  mediaSeconds: number;
  lastPosition: number;
  duration?: number;
}

export interface VideoSkip { videoSkipped: boolean }

export interface AltRequestStatus {
  altTestStatus: AltStatus;
}

export interface TestStartRequest {
  topicId: string;
  mode: TestMode;
  parentConsent: boolean;
}

export interface TestQuestion {
  id: string;
  text: string;
  options: string[];
}

export interface TestSession {
  attemptId: string;
  topicId: string;
  topicTitle: string;
  attemptNo: number;
  mode: TestMode;
  questions: TestQuestion[];
  timeLimitSec: number;
  startedAt: string;
  consentAt: string;
  tabSwitches: number;
  needsReview: boolean;
  isRetest: boolean;
  repeatedQuestions: boolean;
  generatedCount: number;
  warningCount: number;
  warningLimit: number;
  terminated: boolean;
}

export interface FlagCreate {
  type: FlagType;
  time: string;
  durationSec: number;
}

export interface FlagAck {
  id: string;
  tabSwitches: number;
  needsReview: boolean;
  warningCount: number;
  warningLimit: number;
  counted: boolean;
  duplicate: boolean;
  terminated: boolean;
}

export interface AnswerIn {
  questionId: string;
  selectedIndex: number | null;
}

export interface SubmitRequest {
  answers: AnswerIn[];
  conclusionText: string;
}

export interface AnswerResult {
  questionId: string;
  text: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  correct: boolean;
  keyPoint: string | null;
}

export interface AttemptReview {
  decision: ReviewDecision;
  comment: string;
  reviewedBy: string;
  reviewedAt: string;
}

export interface AttemptResult {
  id: string;
  topicId: string;
  topicTitle: string;
  attemptNo: number;
  status: AttemptStatus;
  mode: TestMode;
  signal: Signal | null;
  score: number | null;
  mcqScore: number | null;
  conclusionScore: number | null;
  correctCount: number;
  totalQuestions: number;
  missedPoints: string[];
  aiFeedback: string;
  explanation: string;
  explanationStyle: "none" | "standard" | "simple";
  basicChecking: boolean;
  illusionAlert: boolean;
  illusionReasons: string[];
  needsReview: boolean;
  tabSwitches: number;
  retryCount: number;
  nextAction: NextAction | null;
  nextTopic: TopicRef | null;
  weakPrerequisite: TopicRef | null;
  answers: AnswerResult[];
  conclusionText: string;
  consentAt: string | null;
  createdAt: string | null;
  flagsCount: number;
  warningCount: number;
  warningLimit: number;
  review: AttemptReview | null;
  violations: WarningRecord[];
  videoSkipped: boolean;
  terminatedBy: string | null;
}

export interface TeacherAttemptDecision {
  decision: ReviewDecision;
  comment: string;
}

// ---------- teacher ----------
export interface MissedConcept {
  point: string;
  count: number;
}

export interface StudentRef {
  uid: string;
  name: string;
}

export interface TopicOverview {
  id: string;
  title: string;
  order: number;
  enrolled: number;
  completed: number;
  green: number;
  yellow: number;
  red: number;
  notStarted: number;
  mostMissed: MissedConcept[];
  studentsNeedingHelp: StudentRef[];
}

export interface OverviewTotals {
  students: number;
  attempts: number;
  pendingFlags: number;
  pendingRequests: number;
  pendingReviews: number;
  liveTests: number;
}

export interface TeacherOverview {
  topics: TopicOverview[];
  totals: OverviewTotals;
}

export interface StudentRow {
  uid: string;
  name: string;
  email: string;
  topicsEnrolled: number;
  avgVideoProgress: number;
  latestSignal: Signal | null;
  latestTopicTitle: string | null;
  latestAt: string | null;
  attemptsCount: number;
  flagsCount: number;
  pendingFlags: number;
  pendingReviews: number;
  liveTesting: boolean;
  needsHelp: boolean;
}

export interface FlagOut {
  id: string;
  attemptId: string;
  topicId: string;
  topicTitle: string;
  type: FlagType;
  time: string | null;
  durationSec: number;
  review: Review;
}

export interface FlagReviewUpdate {
  review: Review;
}

export interface ReportTopicRow {
  topicId: string;
  title: string;
  status: EnrollmentStatus | null;
  state: MapState;
  percentWatched: number;
  watchedSeconds: number;
  retryCount: number;
  attemptsCount: number;
  needsHelp: boolean;
  weakPrerequisite: TopicRef | null;
  videoSkipped: boolean;
}

export interface StudentReport {
  student: Profile;
  topics: ReportTopicRow[];
  attempts: AttemptResult[];
  map: KnowledgeMapData;
  flags: FlagOut[];
}

export interface ReviewQueueItem {
  attempt: AttemptResult;
  studentName: string;
  studentUid: string;
  topicTitle: string;
  videoPercent: number;
  videoSkipped: boolean;
}

export interface EndTestResult {
  attemptId: string;
  status: AttemptStatus;
}

export interface AltRequest {
  enrollmentId: string;
  uid: string;
  studentName: string;
  topicId: string;
  topicTitle: string;
  status: AltStatus;
  requestedAt: string | null;
}

export interface AltDecision {
  approve: boolean;
}

export interface KeyPoint {
  id: string;
  text: string;
  example: string | null;
}

export interface TeacherTopic {
  id: string;
  title: string;
  subject: string;
  videoId: string;
  isPlaceholder: boolean;
  durationSec: number | null;
  prerequisites: string[];
  keyPoints: KeyPoint[];
  order: number;
  questionCount: number;
}

export interface TopicUpsert {
  title: string;
  subject: string;
  youtubeUrl: string;
  durationSec?: number | null;
  keyPoints: string[];
  prerequisites: string[];
}

export interface YoutubeCheckRequest {
  url: string;
}

export interface YoutubeCheck {
  videoId: string | null;
  embeddable: boolean;
  title: string | null;
  reason: string | null;
}

// ---------- integrity warnings ----------
export interface FlagEnd {
  durationSec: number;
}

export interface FlagEnded {
  id: string;
  durationSec: number;
}

export interface WarningRecord {
  type: FlagType;
  time: string | null;
  durationSec: number;
  counted: boolean;
}

// ---------- concept heatmap ----------
export type HeatStatus = "unattempted" | "solid" | "recovered" | "missed";

export interface HeatmapStudent {
  uid: string;
  name: string;
}

export interface HeatmapCell {
  uid: string;
  status: HeatStatus;
  missedCount: number;
  attempts: number;
}

export interface HeatmapRow {
  topicId: string;
  topicTitle: string;
  keyPointId: string;
  text: string;
  missedStudents: number;
  attemptedStudents: number;
  missRate: number;
  cells: HeatmapCell[];
}

export interface ConceptHeatmap {
  students: HeatmapStudent[];
  rows: HeatmapRow[];
}

// ---------- certificate ----------
export interface CertificateTopic {
  id: string;
  title: string;
  score: number | null;
  masteredAt: string | null;
}

export interface Certificate {
  eligible: boolean;
  studentName: string;
  subject: string;
  total: number;
  mastered: number;
  topics: CertificateTopic[];
  issuedAt: string | null;
  certificateId: string | null;
}
