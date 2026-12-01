import AsyncStorage from "@react-native-async-storage/async-storage";

import { Card } from "@/data/types";

const STORAGE_KEY = "flashcards.studyActivity.v1";

/** Review cards with at least this many days of interval count as strong. */
export const STRONG_INTERVAL_DAYS = 21;

export type StudyActivity = {
  /** Local calendar day → number of ratings recorded that day. */
  reviewsByDay: Record<string, number>;
  /** Local calendar day → new cards introduced (first rating while state was new). */
  newByDay: Record<string, number>;
};

const EMPTY_ACTIVITY: StudyActivity = { reviewsByDay: {}, newByDay: {} };

export function dayKey(at = Date.now()) {
  const date = new Date(at);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfLocalDay(at = Date.now()) {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function parseStudyActivity(raw: string | null): StudyActivity {
  if (!raw) return { reviewsByDay: {}, newByDay: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<StudyActivity>;
    return {
      reviewsByDay: parsed.reviewsByDay && typeof parsed.reviewsByDay === "object" ? parsed.reviewsByDay : {},
      newByDay: parsed.newByDay && typeof parsed.newByDay === "object" ? parsed.newByDay : {},
    };
  } catch {
    return { reviewsByDay: {}, newByDay: {} };
  }
}

export async function getStudyActivity(): Promise<StudyActivity> {
  return parseStudyActivity(await AsyncStorage.getItem(STORAGE_KEY));
}

export async function setStudyActivity(activity: StudyActivity) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(activity));
}

function bump(map: Record<string, number>, key: string, delta: number) {
  const next = { ...map };
  const value = (next[key] ?? 0) + delta;
  if (value <= 0) delete next[key];
  else next[key] = value;
  return next;
}

export function recordReviewEvent(activity: StudyActivity, wasNew: boolean, at = Date.now()): StudyActivity {
  const key = dayKey(at);
  return {
    reviewsByDay: bump(activity.reviewsByDay, key, 1),
    newByDay: wasNew ? bump(activity.newByDay, key, 1) : activity.newByDay,
  };
}

export function unrecordReviewEvent(activity: StudyActivity, wasNew: boolean, at = Date.now()): StudyActivity {
  const key = dayKey(at);
  return {
    reviewsByDay: bump(activity.reviewsByDay, key, -1),
    newByDay: wasNew ? bump(activity.newByDay, key, -1) : activity.newByDay,
  };
}

export function reviewsOnDay(activity: StudyActivity, at = Date.now()) {
  return activity.reviewsByDay[dayKey(at)] ?? 0;
}

export function newIntroducedOnDay(activity: StudyActivity, at = Date.now()) {
  return activity.newByDay[dayKey(at)] ?? 0;
}

export function reviewsThisWeek(activity: StudyActivity, at = Date.now()) {
  const start = startOfLocalDay(at);
  let total = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    total += activity.reviewsByDay[dayKey(start - offset * 24 * 60 * 60 * 1000)] ?? 0;
  }
  return total;
}

/** Consecutive local days ending today (or yesterday if today is still 0). */
export function studyStreak(activity: StudyActivity, at = Date.now()) {
  const today = dayKey(at);
  const todayCount = activity.reviewsByDay[today] ?? 0;
  let cursor = startOfLocalDay(at);
  if (todayCount === 0) {
    cursor -= 24 * 60 * 60 * 1000;
  }
  let streak = 0;
  while ((activity.reviewsByDay[dayKey(cursor)] ?? 0) > 0) {
    streak += 1;
    cursor -= 24 * 60 * 60 * 1000;
  }
  return streak;
}

export function deckProgressCounts(cards: Card[]) {
  let neu = 0;
  let learning = 0;
  let young = 0;
  let strong = 0;
  for (const card of cards) {
    if (card.state === "new") neu += 1;
    else if (card.state === "learning") learning += 1;
    else if (card.intervalDays >= STRONG_INTERVAL_DAYS) strong += 1;
    else young += 1;
  }
  return { new: neu, learning, young, strong, total: cards.length };
}

export const EMPTY_STUDY_ACTIVITY = EMPTY_ACTIVITY;
