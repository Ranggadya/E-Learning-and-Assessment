"use client";

import type { LocalProgressStore } from "@/types/assessment";
import { useLearnerSession } from "./learner-session";

export function useLocalProgress(): LocalProgressStore {
  return useLearnerSession().progress;
}
