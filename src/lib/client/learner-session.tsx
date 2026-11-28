"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { LocalProfile, LocalProgressStore } from "@/types/assessment";
import type { LearnerUser } from "@/types/auth";

export const EMPTY_PROGRESS_STORE: LocalProgressStore = {
  bySubtestId: {},
  recentAttempts: [],
};

export const DEFAULT_PROFILE: LocalProfile = {
  displayName: "Peserta Mandiri",
  roleTitle: "Persiapan Seleksi Kerja",
};

interface LearnerSessionContextValue {
  user: LearnerUser | null;
  profile: LocalProfile;
  progress: LocalProgressStore;
  setProfileOptimistic: (next: LocalProfile) => void;
  clearProgressOptimistic: () => void;
}

const LearnerSessionContext = createContext<LearnerSessionContextValue>({
  user: null,
  profile: DEFAULT_PROFILE,
  progress: EMPTY_PROGRESS_STORE,
  setProfileOptimistic: () => {},
  clearProgressOptimistic: () => {},
});

interface LearnerSessionProviderProps {
  user: LearnerUser;
  initialProgress: LocalProgressStore;
  children: React.ReactNode;
}

export function LearnerSessionProvider({
  user,
  initialProgress,
  children,
}: LearnerSessionProviderProps) {
  const [clearedBase, setClearedBase] = useState<LocalProgressStore | null>(null);
  const [profileOverride, setProfileOverride] = useState<{
    baseUser: LearnerUser;
    profile: LocalProfile;
  } | null>(null);

  const progress =
    clearedBase === initialProgress ? EMPTY_PROGRESS_STORE : initialProgress;

  const profile = useMemo<LocalProfile>(() => {
    if (profileOverride && profileOverride.baseUser === user) {
      return profileOverride.profile;
    }
    return {
      displayName: user.displayName,
      roleTitle: user.roleTitle,
    };
  }, [profileOverride, user]);

  const setProfileOptimistic = useCallback(
    (next: LocalProfile) => {
      setProfileOverride({ baseUser: user, profile: next });
    },
    [user],
  );

  const clearProgressOptimistic = useCallback(() => {
    setClearedBase(initialProgress);
  }, [initialProgress]);

  const value = useMemo<LearnerSessionContextValue>(
    () => ({
      user,
      profile,
      progress,
      setProfileOptimistic,
      clearProgressOptimistic,
    }),
    [clearProgressOptimistic, profile, progress, setProfileOptimistic, user],
  );

  return (
    <LearnerSessionContext.Provider value={value}>
      {children}
    </LearnerSessionContext.Provider>
  );
}

export function useLearnerSession(): LearnerSessionContextValue {
  return useContext(LearnerSessionContext);
}
