# LearnTrace AI — living spec

LearnTrace AI verifies understanding through **Watch or Skip → Integrity Test → AI Signal → Teacher Review → Completion**.

## Stack and access
- React 19 + TypeScript + Tailwind v4 frontend; FastAPI backend; Firebase Authentication/Firestore; Gemini scoring with keyword fallback.
- Firebase email/password and Google sign-in. Roles: `student`, `teacher`. No admin role.
- All API routes are under `/api`; Firebase ID tokens protect every private backend route.
- Demo mode removed — sign-in is email/password or Google only. Credentials remain in `memory/test_credentials.md`.

## Student flow
- Home shows topics, Knowledge Map, certificate, XP/level/streak/badges and the class top-10 leaderboard.
- Topic page embeds the teacher-provided YouTube lesson, supports 0.5×–2×, tracks verified media-position ranges, ignores forward seeks, and resumes playback.
- The test is always available after enrollment. “I already know this topic…” marks `videoSkipped=true`; students never enter video links.
- Five MCQs (no confidence input) plus a short conclusion. A high MCQ score with a weak/generic conclusion triggers the mismatch alert.
- Submit gives instant AI green/yellow/red feedback and updates the Knowledge Map, then enrollment becomes `submitted` until teacher review.
- Teacher approval changes enrollment to `completed` and unlocks dependent topics. Retry includes the teacher comment and new questions. After 3 retry decisions, rewatch/revise is required and the count resets.

## Integrity mode
- Fullscreen required; focus loss hides/pauses the test; conclusion paste is blocked.
- Violations: fullscreen exit, focus/tab loss, multiple faces, no face for 10 seconds, camera off, paste attempt.
- First two show warnings. The third terminates the attempt, stops camera/audio, stores only event type/time/duration, and emails/notifies the teacher. Terminated attempts are not scored red.
- Teacher can Allow retake or Keep terminated, and can remotely End test for any live attempt. Student/teacher screens update through Firestore `onSnapshot` listeners.
- Camera video is processed on-device and never recorded, uploaded or stored.

## Rewards
- Server-only awards: video watched +10, submission +20, green +20, teacher-approved completion +50, 3-day streak +30. Terminated tests get no XP.
- Levels: Beginner, Explorer, Achiever, Master. Badges: First Topic, Fast Learner, Perfect Score, 7-Day Streak, No Warnings, Comeback.
- Every award is audited in `rewardEvents/{eventId}`. User reward fields are server-write only.

## Firestore contracts
- `enrollments.status`: enrolled | watching | testing | submitted | completed | terminated.
- `attempts.status`: in_progress | submitted | terminated | reviewed.
- Attempts include `review {decision, comment, reviewedBy, reviewedAt}`, `violations[]` (API projection of integrityFlags), and `videoSkipped`.
- `users`: name/email/role/photoURL/createdAt plus xp/level/streak/lastActiveDate/badges.
- Backend alone writes attempts, signals, review decisions, learning statuses, Knowledge Map, XP and badges. Rules allow only scoped reads/listeners.

## Teacher dashboard
- Live indicator and realtime counts; Review tab badge; toast on new submission.
- Review queue shows student/topic, signal, conclusion, MCQ result, violations, video watched/skipped, comment, Approve/Request retry.
- Live-test list supports remote End test. Existing class overview, student report, heatmap, no-camera approvals and teacher-only topic/video editor remain.

## Seed
- Data Structures: Arrays → Linked Lists → Stacks/Queues → Recursion, 8 questions per topic, real YouTube IDs.
- Demo student has one completed topic, one submitted review item, 140 XP, a 3-day streak and three badges. Queues is enrolled and ready for an end-to-end test.

## Key API additions
- `POST /student/topics/{id}/skip-video`
- `POST /tests/{id}/terminate`
- `GET /teacher/reviews`, `GET /teacher/live-tests`
- `POST /teacher/attempts/{id}/review`, `POST /teacher/attempts/{id}/end`