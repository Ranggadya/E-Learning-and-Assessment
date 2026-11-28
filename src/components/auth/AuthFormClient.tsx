"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { IconArrowRight, IconBookOpen } from "@/components/ui/Icons";

type AuthMode = "login" | "register";

interface AuthFormClientProps {
  initialMode: AuthMode;
  nextPath: string;
  sessionExpired: boolean;
}

export function AuthFormClient({
  initialMode,
  nextPath,
  sessionExpired,
}: AuthFormClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    sessionExpired ? "Sesi login sebelumnya sudah berakhir. Silakan masuk kembali." : null,
  );

  function handleSwitchMode(next: AuthMode) {
    setMode(next);
    setErrorMessage(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload =
      mode === "login"
        ? { username, password }
        : {
            username,
            password,
            displayName: displayName.trim() || undefined,
            roleTitle: roleTitle.trim() || undefined,
          };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setErrorMessage(data?.error ?? "Gagal memproses autentikasi.");
        setSubmitting(false);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Gangguan jaringan. Periksa koneksi lalu coba lagi.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <div className="inline-flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
            <IconBookOpen className="h-4 w-4" />
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink">e-assessment</span>
        </div>
        <ThemeToggle compact />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] dark:shadow-none sm:p-7">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              {mode === "login" ? "Masuk ke Akun Latihan" : "Buat Akun Latihan"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Seluruh hasil tes, pembahasan, dan progres belajar disimpan di database dan tetap aktif selama 1 tahun di perangkat ini.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Pilih mode autentikasi"
            className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => handleSwitchMode("login")}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mode === "login"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => handleSwitchMode("register")}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mode === "register"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200"
            >
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "register" ? (
              <div>
                <label htmlFor="auth-display-name" className="block text-xs font-semibold text-ink-secondary">
                  Nama Tampilan
                </label>
                <input
                  id="auth-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: Rangga"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-username" className="block text-xs font-semibold text-ink-secondary">
                Username
              </label>
              <input
                id="auth-username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="contoh: karis_01"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-ink-secondary">
                Password
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                required
                minLength={6}
                maxLength={128}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
              />
            </div>

            {mode === "register" ? (
              <div>
                <label htmlFor="auth-role-title" className="block text-xs font-semibold text-ink-secondary">
                  Target Posisi <span className="font-normal text-ink-muted">(opsional)</span>
                </label>
                <input
                  id="auth-role-title"
                  name="roleTitle"
                  type="text"
                  maxLength={50}
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="Contoh: Management Trainee / Software Engineer"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-hover disabled:opacity-60"
            >
              <span>
                {submitting
                  ? "Memproses..."
                  : mode === "login"
                    ? "Masuk"
                    : "Buat Akun & Mulai"}
              </span>
              {!submitting ? <IconArrowRight className="h-4 w-4" /> : null}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
