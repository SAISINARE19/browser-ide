"""Pydantic models for every LearnTrace endpoint. Mirrored by hand in frontend/src/lib/types.ts."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

Role = Literal["student", "teacher"]
Signal = Literal["green", "yellow", "red"]
MapState = Literal["green", "yellow", "red", "not started"]
EnrollmentStatus = Literal["enrolled", "watching", "testing", "submitted", "completed", "terminated"]
FlagType = Literal[
    "tab_switch", "window_blur", "fullscreen_exit", "no_face", "multiple_faces", "camera_off", "paste_attempt", "looked_away"
]
Review = Literal["pending", "genuine", "false_alarm"]
AltStatus = Literal["none", "requested", "approved", "declined"]
NextAction = Literal["next_topic", "retest", "rewatch", "revise_prerequisite", "all_done", "teacher_review", "terminated"]
TestMode = Literal["integrity", "alternative"]
AttemptStatus = Literal["in_progress", "submitted", "terminated", "reviewed"]
ReviewDecision = Literal["approved", "retry"]


# ---------- profile ----------
class Profile(BaseModel):
    uid: str
    name: str
    email: str
    role: Role
    createdAt: Optional[datetime] = None
    photoURL: Optional[str] = None
    xp: int = 0
    level: str = "Beginner"
    streak: int = 0
    lastActiveDate: Optional[str] = None
    badges: list[str] = Field(default_factory=list)


class ProfileCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: Role


class Health(BaseModel):
    status: str
    database: bool


# ---------- shared ----------
class TopicRef(BaseModel):
    id: str
    title: str
    state: MapState = "not started"


class MapNode(BaseModel):
    id: str
    title: str
    subject: str
    order: int
    prerequisites: list[str]
    state: MapState
    unlocked: bool
    mastered: bool
    weakPrerequisiteId: Optional[str] = None


class KnowledgeMapData(BaseModel):
    nodes: list[MapNode]
    reviseFirstIds: list[str]


class WatchedRange(BaseModel):
    start: float
    end: float


class VideoProgress(BaseModel):
    topicId: str
    watchedSeconds: float
    lastPosition: float
    percentWatched: float
    watchedRanges: list[WatchedRange]
    completed: bool
    videoSkipped: bool = False
    updatedAt: Optional[datetime] = None


# ---------- student ----------
class TopicSummary(BaseModel):
    id: str
    title: str
    subject: str
    order: int
    prerequisites: list[str]
    prerequisiteTitles: list[str]
    isPlaceholder: bool
    durationSec: Optional[float] = None
    unlocked: bool
    enrolled: bool
    status: Optional[EnrollmentStatus] = None
    state: MapState
    percentWatched: float
    retryCount: int
    attemptsCount: int
    videoSkipped: bool = False
    weakPrerequisite: Optional[TopicRef] = None


class StudentStats(BaseModel):
    total: int
    mastered: int
    inProgress: int
    attempts: int


class LeaderboardEntry(BaseModel):
    rank: int
    name: str
    xp: int
    level: str
    isCurrentUser: bool = False


class RewardSummary(BaseModel):
    xp: int
    level: str
    nextLevel: Optional[str] = None
    nextLevelXp: Optional[int] = None
    progressPercent: float
    streak: int
    badges: list[str]


class StudentDashboard(BaseModel):
    topics: list[TopicSummary]
    map: KnowledgeMapData
    stats: StudentStats
    rewards: RewardSummary
    leaderboard: list[LeaderboardEntry]


class LatestAttempt(BaseModel):
    id: str
    attemptNo: int
    signal: Signal
    score: int
    createdAt: Optional[datetime] = None


class TopicDetail(BaseModel):
    summary: TopicSummary
    videoId: str
    keyPoints: list[str]
    progress: Optional[VideoProgress] = None
    latestAttempt: Optional[LatestAttempt] = None
    canTakeTest: bool
    testBlockedReason: Optional[str] = None
    mustRewatch: bool
    needsHelp: bool
    altTestStatus: AltStatus
    inProgressAttemptId: Optional[str] = None
    underReview: bool = False


class ProgressSegment(BaseModel):
    start: float = Field(ge=0)
    end: float = Field(ge=0)


class ProgressUpdate(BaseModel):
    segments: list[ProgressSegment] = Field(default_factory=list, max_length=300)
    mediaSeconds: float = Field(default=0, ge=0, le=7200)
    lastPosition: float = Field(default=0, ge=0)
    duration: Optional[float] = Field(default=None, gt=0, le=36000)


class VideoSkip(BaseModel):
    videoSkipped: bool


class AltRequestStatus(BaseModel):
    altTestStatus: AltStatus


# ---------- tests ----------
class TestStartRequest(BaseModel):
    topicId: str
    mode: TestMode = "integrity"
    parentConsent: bool = False


class TestQuestion(BaseModel):
    id: str
    text: str
    options: list[str]


class TestSession(BaseModel):
    attemptId: str
    topicId: str
    topicTitle: str
    attemptNo: int
    mode: TestMode
    questions: list[TestQuestion]
    timeLimitSec: int
    startedAt: datetime
    consentAt: datetime
    tabSwitches: int
    needsReview: bool
    isRetest: bool
    repeatedQuestions: bool
    generatedCount: int
    warningCount: int
    warningLimit: int
    terminated: bool


class FlagCreate(BaseModel):
    type: FlagType
    time: datetime
    durationSec: float = Field(default=0, ge=0, le=7200)


class FlagAck(BaseModel):
    id: str
    tabSwitches: int
    needsReview: bool
    warningCount: int
    warningLimit: int
    counted: bool
    duplicate: bool = False
    terminated: bool


class FlagEnd(BaseModel):
    durationSec: float = Field(ge=0, le=7200)


class FlagEnded(BaseModel):
    id: str
    durationSec: float


class WarningRecord(BaseModel):
    type: FlagType
    time: Optional[datetime] = None
    durationSec: float
    counted: bool


class AnswerIn(BaseModel):
    questionId: str
    selectedIndex: Optional[int] = Field(default=None, ge=0, le=9)


class SubmitRequest(BaseModel):
    answers: list[AnswerIn] = Field(default_factory=list, max_length=10)
    conclusionText: str = Field(default="", max_length=3000)


class AnswerResult(BaseModel):
    questionId: str
    text: str
    options: list[str]
    selectedIndex: Optional[int] = None
    correctIndex: int
    correct: bool
    keyPoint: Optional[str] = None


class AttemptReview(BaseModel):
    decision: ReviewDecision
    comment: str = ""
    reviewedBy: str
    reviewedAt: datetime


class AttemptResult(BaseModel):
    id: str
    topicId: str
    topicTitle: str
    attemptNo: int
    status: AttemptStatus
    mode: TestMode
    signal: Optional[Signal] = None
    score: Optional[int] = None
    mcqScore: Optional[int] = None
    conclusionScore: Optional[int] = None
    correctCount: int = 0
    totalQuestions: int = 0
    missedPoints: list[str] = Field(default_factory=list)
    aiFeedback: str = ""
    explanation: str = ""
    explanationStyle: Literal["none", "standard", "simple"] = "none"
    basicChecking: bool = False
    illusionAlert: bool = False
    illusionReasons: list[str] = Field(default_factory=list)
    needsReview: bool = False
    tabSwitches: int = 0
    retryCount: int = 0
    nextAction: Optional[NextAction] = None
    nextTopic: Optional[TopicRef] = None
    weakPrerequisite: Optional[TopicRef] = None
    answers: list[AnswerResult] = Field(default_factory=list)
    conclusionText: str = ""
    consentAt: Optional[datetime] = None
    createdAt: Optional[datetime] = None
    flagsCount: int = 0
    warningCount: int = 0
    warningLimit: int = 3
    review: Optional[AttemptReview] = None
    violations: list[WarningRecord] = Field(default_factory=list)
    videoSkipped: bool = False
    terminatedBy: Optional[str] = None


class TeacherAttemptDecision(BaseModel):
    decision: ReviewDecision
    comment: str = Field(default="", max_length=500)


# ---------- teacher ----------
class MissedConcept(BaseModel):
    point: str
    count: int


class StudentRef(BaseModel):
    uid: str
    name: str


class TopicOverview(BaseModel):
    id: str
    title: str
    order: int
    enrolled: int
    completed: int
    green: int
    yellow: int
    red: int
    notStarted: int
    mostMissed: list[MissedConcept]
    studentsNeedingHelp: list[StudentRef]


class OverviewTotals(BaseModel):
    students: int
    attempts: int
    pendingFlags: int
    pendingRequests: int
    pendingReviews: int
    liveTests: int


class TeacherOverview(BaseModel):
    topics: list[TopicOverview]
    totals: OverviewTotals


class StudentRow(BaseModel):
    uid: str
    name: str
    email: str
    topicsEnrolled: int
    avgVideoProgress: float
    latestSignal: Optional[Signal] = None
    latestTopicTitle: Optional[str] = None
    latestAt: Optional[datetime] = None
    attemptsCount: int
    flagsCount: int
    pendingFlags: int
    pendingReviews: int
    liveTesting: bool
    needsHelp: bool


class FlagOut(BaseModel):
    id: str
    attemptId: str
    topicId: str
    topicTitle: str
    type: FlagType
    time: Optional[datetime] = None
    durationSec: float
    review: Review


class FlagReviewUpdate(BaseModel):
    review: Review


class ReportTopicRow(BaseModel):
    topicId: str
    title: str
    status: Optional[EnrollmentStatus] = None
    state: MapState
    percentWatched: float
    watchedSeconds: float
    retryCount: int
    attemptsCount: int
    needsHelp: bool
    weakPrerequisite: Optional[TopicRef] = None
    videoSkipped: bool = False


class StudentReport(BaseModel):
    student: Profile
    topics: list[ReportTopicRow]
    attempts: list[AttemptResult]
    map: KnowledgeMapData
    flags: list[FlagOut]


class ReviewQueueItem(BaseModel):
    attempt: AttemptResult
    studentName: str
    studentUid: str
    topicTitle: str
    videoPercent: float
    videoSkipped: bool


class EndTestResult(BaseModel):
    attemptId: str
    status: AttemptStatus


class AltRequest(BaseModel):
    enrollmentId: str
    uid: str
    studentName: str
    topicId: str
    topicTitle: str
    status: AltStatus
    requestedAt: Optional[datetime] = None


class AltDecision(BaseModel):
    approve: bool


class KeyPoint(BaseModel):
    id: str
    text: str
    example: Optional[str] = None


class TeacherTopic(BaseModel):
    id: str
    title: str
    subject: str
    videoId: str
    isPlaceholder: bool
    durationSec: Optional[float] = None
    prerequisites: list[str]
    keyPoints: list[KeyPoint]
    order: int
    questionCount: int


class TopicUpsert(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    subject: str = Field(default="Data Structures", min_length=2, max_length=60)
    youtubeUrl: str = Field(default="", max_length=300)
    durationSec: Optional[float] = Field(default=None, gt=0, le=36000)
    keyPoints: list[str] = Field(min_length=1, max_length=12)
    prerequisites: list[str] = Field(default_factory=list, max_length=10)


class YoutubeCheckRequest(BaseModel):
    url: str = Field(min_length=1, max_length=300)


class YoutubeCheck(BaseModel):
    videoId: Optional[str] = None
    embeddable: bool
    title: Optional[str] = None
    reason: Optional[str] = None


# ---------- concept heatmap ----------
HeatStatus = Literal["unattempted", "solid", "recovered", "missed"]


class HeatmapStudent(BaseModel):
    uid: str
    name: str


class HeatmapCell(BaseModel):
    uid: str
    status: HeatStatus
    missedCount: int
    attempts: int


class HeatmapRow(BaseModel):
    topicId: str
    topicTitle: str
    keyPointId: str
    text: str
    missedStudents: int
    attemptedStudents: int
    missRate: float
    cells: list[HeatmapCell]


class ConceptHeatmap(BaseModel):
    students: list[HeatmapStudent]
    rows: list[HeatmapRow]


# ---------- certificate ----------
class CertificateTopic(BaseModel):
    id: str
    title: str
    score: Optional[int] = None
    masteredAt: Optional[datetime] = None


class Certificate(BaseModel):
    eligible: bool
    studentName: str
    subject: str
    total: int
    mastered: int
    topics: list[CertificateTopic]
    issuedAt: Optional[datetime] = None
    certificateId: Optional[str] = None
