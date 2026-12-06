# LearnTrace AI — PRD

## Original problem statement
User uploaded their existing LearnTrace AI project ("run this and then we will continue"), then asked to
"remove firebase authentication and add your own authentication and ai", then requested a UI refresh
(login page with interactive characters, new transparent logo, cleaner navbar, warm My Learning theme with an
animated paper plane).

## Architecture
- Frontend: Vite + React 19 + TypeScript + Tailwind v4 (port 3000, `/api` proxied to backend)
- Backend: FastAPI (port 8001), MongoDB via motor (`lib/store.py` document helpers replace Firestore)
- Auth: Emergent-managed Clerk (email+password + Google). Role (student/teacher) stored in Mongo `users`, picked on /complete-profile
- AI: Gemini (gemini-3.5-flash, fallback gemini-3-flash-preview) via Emergent universal key; keyword "basic checking" fallback
- Email: Emergent managed email (EMERGENT_EMAIL_KEY not provisioned yet — teacher alert emails are skipped until set)
- Live updates: polling (5–15s) replaced Firestore onSnapshot listeners

## Personas
Students (watch → integrity test → AI signal → improve), Teachers (review queue, live tests, class analytics, topic editor)

## Implemented
- 2026-12-06: Project unpacked and running; Firebase Auth + Firestore removed; Clerk auth; MongoDB storage; AI on universal key; starter Data Structures topics auto-seeded (first teacher to sign up owns them)
- 2026-12-06: UI refresh — LoginBuddies (3 characters with cursor tracking, blinking, cover eyes on password, look at input when shown), new cropped transparent logo, nav pills removed, My Learning warm theme (waves, floating icons, sparkles, looping paper plane with fading dashed trail), leaderboard empty state, reduced-motion support

- 2026-12-06: CHECKPOINT 1 (git tag checkpoint-1) saved before community features
- 2026-12-06: Community layer — Explore (for-you, search/filters, trending/toughest/most understood/new, YouTube thumbnails, learning map, badges to chase, top explorers, recent achievements w/ kudos, learning paths, AI daily discovery quiz, seasonal challenge), 17 badges + monthly seasonal badge with rarity tiers + unlock animation, XP shop (themes/frames/Byte outfits; balance = xp - xpSpent), public profiles /u/:username (class-only default, public/private, hide sections, pinned badges, heatmap, certificates, teacher private insights, share link + PNG card), People search by name/@username (cross-class limited name card), follow/follow back, Instagram-style notifications bell, Hall of Fame. QA (+clerk_test) accounts hidden from real users.

## Backlog
- P1: Turn on teacher alert emails (Emergent email key)
- P1: Apply the warm theme to topic / result pages for consistency
- P2: Streak/level written atomically with XP; dedupe /api/me + /api/clerk/config calls
- P2: Move starter topics from the QA teacher (Tara) to the real teacher account
- P2: Notification push/email for follows and kudos
