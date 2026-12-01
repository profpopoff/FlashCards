import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  EMPTY_STUDY_ACTIVITY,
  StudyActivity,
  getStudyActivity,
  recordReviewEvent,
  setStudyActivity,
  unrecordReviewEvent,
} from "@/data/study-activity";

type StudyActivityContextValue = {
  ready: boolean;
  activity: StudyActivity;
  recordReview: (wasNew: boolean) => Promise<void>;
  unrecordReview: (wasNew: boolean) => Promise<void>;
};

const StudyActivityContext = createContext<StudyActivityContextValue | null>(null);

export function StudyActivityProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [activity, setActivity] = useState<StudyActivity>(EMPTY_STUDY_ACTIVITY);

  useEffect(() => {
    let active = true;
    getStudyActivity()
      .then((value) => {
        if (!active) return;
        setActivity(value);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const recordReview = useCallback(async (wasNew: boolean) => {
    setActivity((current) => {
      const next = recordReviewEvent(current, wasNew);
      void setStudyActivity(next);
      return next;
    });
  }, []);

  const unrecordReview = useCallback(async (wasNew: boolean) => {
    setActivity((current) => {
      const next = unrecordReviewEvent(current, wasNew);
      void setStudyActivity(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      ready,
      activity,
      recordReview,
      unrecordReview,
    }),
    [ready, activity, recordReview, unrecordReview],
  );

  return <StudyActivityContext.Provider value={value}>{children}</StudyActivityContext.Provider>;
}

export function useStudyActivity() {
  const value = useContext(StudyActivityContext);
  if (!value) throw new Error("useStudyActivity must be used within StudyActivityProvider");
  return value;
}
