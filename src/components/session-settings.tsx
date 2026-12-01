import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  DEFAULT_NEW_CARD_CAP,
  NewCardCap,
  getNewCardCap,
  setNewCardCap as persistNewCardCap,
} from "@/data/new-card-cap";
import {
  DEFAULT_SESSION_SIZE,
  getSessionSize,
  SessionSize,
  setSessionSize as persistSessionSize,
} from "@/data/session-size";
import {
  DEFAULT_STUDY_MODE,
  getStudyMode,
  StudyMode,
  setStudyMode as persistStudyMode,
} from "@/data/study-mode";

type SessionSettingsContextValue = {
  ready: boolean;
  sessionSize: SessionSize;
  setSessionSize: (size: SessionSize) => Promise<void>;
  newCardCap: NewCardCap;
  setNewCardCap: (cap: NewCardCap) => Promise<void>;
  studyMode: StudyMode;
  setStudyMode: (mode: StudyMode) => Promise<void>;
};

const SessionSettingsContext = createContext<SessionSettingsContextValue | null>(null);

export function SessionSettingsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [sessionSize, setSessionSizeState] = useState<SessionSize>(DEFAULT_SESSION_SIZE);
  const [newCardCap, setNewCardCapState] = useState<NewCardCap>(DEFAULT_NEW_CARD_CAP);
  const [studyMode, setStudyModeState] = useState<StudyMode>(DEFAULT_STUDY_MODE);

  useEffect(() => {
    let active = true;
    Promise.all([getSessionSize(), getNewCardCap(), getStudyMode()])
      .then(([size, cap, mode]) => {
        if (!active) return;
        setSessionSizeState(size);
        setNewCardCapState(cap);
        setStudyModeState(mode);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setSessionSize = useCallback(async (size: SessionSize) => {
    setSessionSizeState(size);
    await persistSessionSize(size);
  }, []);

  const setNewCardCap = useCallback(async (cap: NewCardCap) => {
    setNewCardCapState(cap);
    await persistNewCardCap(cap);
  }, []);

  const setStudyMode = useCallback(async (mode: StudyMode) => {
    setStudyModeState(mode);
    await persistStudyMode(mode);
  }, []);

  const value = useMemo(
    () => ({
      ready,
      sessionSize,
      setSessionSize,
      newCardCap,
      setNewCardCap,
      studyMode,
      setStudyMode,
    }),
    [ready, sessionSize, setSessionSize, newCardCap, setNewCardCap, studyMode, setStudyMode],
  );

  return <SessionSettingsContext.Provider value={value}>{children}</SessionSettingsContext.Provider>;
}

export function useSessionSettings() {
  const value = useContext(SessionSettingsContext);
  if (!value) throw new Error("useSessionSettings must be used within SessionSettingsProvider");
  return value;
}
