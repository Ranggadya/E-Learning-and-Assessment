"use client";

import type { LocalProfile } from "@/types/assessment";
import { DEFAULT_PROFILE, useLearnerSession } from "./learner-session";

export const DEFAULT_LOCAL_PROFILE: LocalProfile = DEFAULT_PROFILE;

function sanitizeField(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, maxLen).trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function sanitizeLocalProfile(raw: unknown): LocalProfile {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_LOCAL_PROFILE;
  }
  const obj = raw as Record<string, unknown>;
  return {
    displayName: sanitizeField(obj.displayName, 40, DEFAULT_LOCAL_PROFILE.displayName),
    roleTitle: sanitizeField(obj.roleTitle, 50, DEFAULT_LOCAL_PROFILE.roleTitle),
  };
}

export function useLocalProfile(): LocalProfile {
  return useLearnerSession().profile;
}
