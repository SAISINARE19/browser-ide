// Mirrors backend/routers/community.py responses.
import type { KnowledgeMapData, MapState } from "./types";

export type Rarity = "Common" | "Rare" | "Epic" | "Legendary";
export type Visibility = "class" | "public" | "private";
export type Section = "stats" | "badges" | "topics" | "activity" | "certificates";
export type KudosEmoji = "clap" | "fire" | "star" | "heart";

export interface Equipped {
  theme?: string;
  frame?: string;
  outfit?: string;
}

export interface PersonCard {
  uid: string;
  username: string;
  name: string;
  photoURL: string | null;
  role: "student" | "teacher";
  level: string;
  xp: number;
  streak: number;
  badgeCount: number;
  equipped: Equipped;
}

export interface BadgeInfo {
  name: string;
  desc: string;
  icon: string;
  rarity: Rarity;
  ownedPct: number;
  seasonal?: boolean;
  owned?: boolean;
  progress?: number;
  target?: number;
  endsAt?: string | null;
}

export interface ActivityItem {
  id: string;
  type: string;
  text: string;
  badge?: string | null;
  createdAt: string | null;
  user: PersonCard;
  kudos: Partial<Record<KudosEmoji, number>>;
  myKudos: KudosEmoji | null;
}

export interface MySettings {
  username: string;
  bio: string;
  visibility: Visibility;
  hiddenSections: Section[];
  pinnedBadges: string[];
  equipped: Required<Equipped>;
  owned: string[];
  balance: number;
}

export interface PublicProfile extends Omit<PersonCard, "xp" | "level" | "streak"> {
  xp: number | null;
  level: string | null;
  streak: number | null;
  bestStreak: number | null;
  bio: string;
  joinedAt: string | null;
  kudosReceived: number;
  visibility: Visibility;
  relation: "self" | "teacher" | "classmate" | "public" | "limited";
  limited?: boolean;
  followers: number;
  following: number;
  isFollowing: boolean;
  hiddenSections: Section[];
  teacherTopics?: number;
  subjects?: { subject: string; understood: number; total: number }[] | null;
  understoodTopics?: { id: string; title: string; subject: string }[] | null;
  badges?: BadgeInfo[] | null;
  pinnedBadges?: BadgeInfo[] | null;
  heatmap?: { date: string; count: number }[] | null;
  certificates?: { subject: string; topics: number; issuedAt: string | null }[] | null;
  activity?: ActivityItem[] | null;
  teacherInsights?: { attempts: number; avgScore: number | null; warnings: number; needsHelp: string[]; lastActive: string | null };
}

export interface ExploreTopic {
  id: string;
  title: string;
  subject: string;
  durationSec: number;
  learners: number;
  trending: number;
  understoodRate: number | null;
  isNew: boolean;
  state: MapState;
  enrolled: boolean;
  unlocked: boolean;
  xpReward: number;
  keyPointCount: number;
  videoId: string;
}

export interface PersonResult extends PersonCard {
  bio: string;
  pinnedBadges: string[];
  classmate: boolean;
  isPublic: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  limited: boolean;
}

export interface NotificationItem {
  id: string;
  type: "follow" | "kudos" | "badge" | string;
  text: string;
  link: string | null;
  read: boolean;
  createdAt: string | null;
  actor: PersonCard | null;
  isFollowingActor: boolean;
}

export interface SeasonInfo {
  name: string;
  desc: string;
  progress: number;
  target: number;
  endsAt: string;
  owned: boolean;
}

export interface ExploreData {
  forYou: { continue: ExploreTopic[]; recommended: ExploreTopic[]; weakSpots: ExploreTopic[] };
  topics: ExploreTopic[];
  trending: ExploreTopic[];
  toughest: ExploreTopic[];
  mostUnderstood: ExploreTopic[];
  newTopics: ExploreTopic[];
  map: KnowledgeMapData;
  badgesToChase: BadgeInfo[];
  season: SeasonInfo;
  topExplorers: (PersonCard & { weekXp: number })[];
  recentAchievements: ActivityItem[];
  learningPaths: { steps: { id: string; title: string }[]; learners: number; suggested: boolean }[];
}

export interface DailyQuiz {
  date: string;
  topicId: string;
  topicTitle: string;
  subject: string;
  fact: string;
  questions: { text: string; options: string[] }[];
  result: {
    correct: number;
    total: number;
    xp: number;
    review: { chosen: number; correctIndex: number; correct: boolean; explanation: string }[];
  } | null;
}

export interface ShopItem {
  id: string;
  slot: "theme" | "frame" | "outfit";
  name: string;
  price: number;
  preview?: string;
  owned: boolean;
  equipped: boolean;
}

export interface HallOfFame {
  topExplorers: (PersonCard & { value: number })[];
  rarestBadges: (PersonCard & { badge: string; rarity: Rarity; ownedPct: number })[];
  longestStreaks: (PersonCard & { value: number })[];
  mostUnderstood: (PersonCard & { value: number })[];
  scope: "class" | "public";
}
