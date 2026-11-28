import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFormClient } from "@/components/auth/AuthFormClient";
import { sanitizeNextPath } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";

export const metadata: Metadata = {
  title: "Masuk · e-assessment",
};

interface LoginPageProps {
  searchParams: Promise<{
    mode?: string;
    next?: string;
    expired?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [learner, sp] = await Promise.all([getCurrentLearner(), searchParams]);
  const nextPath = sanitizeNextPath(sp.next);

  if (learner) {
    redirect(nextPath);
  }

  return (
    <AuthFormClient
      initialMode={sp.mode === "register" ? "register" : "login"}
      nextPath={nextPath}
      sessionExpired={sp.expired === "1"}
    />
  );
}
