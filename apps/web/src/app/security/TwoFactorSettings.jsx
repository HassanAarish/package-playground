"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmTwoFactor, disableTwoFactor, regenerateBackupCodes, startTwoFactorSetup } from "@/app/actions";

const card = "rounded-2xl border border-line bg-card p-6";
const button = "rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60";
const secondary = "rounded-lg border border-line px-4 py-2 text-sm hover:border-ink disabled:opacity-60";
const input = "w-40 rounded-lg border border-line px-3 py-2 font-mono text-sm tracking-wider";

/** An error from the API, with attempts left or the lockout, in words. */
function Problem({ result }) {
  if (!result?.error) return null;
  const minutes = result.retryAfterMs ? Math.ceil(result.retryAfterMs / 60_000) : 0;
  return (
    <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {result.error}
      {result.reason === "locked" && (minutes > 0 ? ` Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` : " Try again later.")}
      {result.attemptsLeft !== undefined && ` ${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? "" : "s"} left.`}
    </p>
  );
}

/** A form with one code field, calling `action(code)`. `onError` can take over a failure. */
function CodeForm({ label, submit, action, onDone, onError, pending, run }) {
  const [result, setResult] = useState(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get("code");
        run(async () => {
          const answer = await action(code);
          if (!answer?.error) onDone(answer);
          else if (!onError?.(answer)) setResult(answer);
        });
      }}
    >
      <label className="block text-sm">
        <span className="mb-1 block">{label}</span>
        <span className="flex flex-wrap gap-2">
          <input name="code" required autoComplete="one-time-code" maxLength={20} className={input} aria-label={label} />
          <button type="submit" disabled={pending} className={button}>
            {submit}
          </button>
        </span>
      </label>
      <Problem result={result} />
    </form>
  );
}

/** Backup codes, shown once, to copy or save. */
function BackupCodes({ codes, onDone }) {
  return (
    <div className={`${card} border-amber-300 bg-amber-50/50`}>
      <h2 className="font-semibold">Save your backup codes</h2>
      <p className="mt-1 text-sm text-muted">
        Each one signs you in once if you lose your phone. They&apos;re only shown now: they&apos;re stored as hashes.
      </p>
      <ul aria-label="Backup codes" className="mt-4 grid max-w-md grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((code) => (
          <li key={code} className="rounded bg-card px-3 py-1.5 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-2">
        <button type="button" className={secondary} onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}>
          Copy
        </button>
        <button type="button" className={button} onClick={onDone}>
          I&apos;ve saved them
        </button>
      </div>
    </div>
  );
}

/** Turning 2FA on and off, and the backup codes. */
export function TwoFactorSettings({ status }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const [message, setMessage] = useState(null);
  const run = (work) => startTransition(work);
  const finish = () => {
    setSetup(null);
    setCodes(null);
    router.refresh();
  };

  if (codes) return <BackupCodes codes={codes} onDone={finish} />;

  if (setup) {
    return (
      <section className={card}>
        <h2 className="font-semibold">Set up your authenticator app</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Open Google Authenticator, Microsoft Authenticator, 1Password or a similar app.</li>
          <li>Scan the QR code, or type the key.</li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-6">
          {/* A data: URL, so a plain <img> (next/image has nothing to optimize) */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded-lg border border-line" />
          <div className="space-y-1 text-sm">
            <p className="text-muted">Key</p>
            <p data-testid="setup-key" className="font-mono">
              {setup.secret}
            </p>
          </div>
        </div>
        <div className="mt-5">
          <CodeForm
            label="Code from the app"
            submit="Turn on"
            action={confirmTwoFactor}
            onDone={(answer) => setCodes(answer.backupCodes)}
            onError={(answer) => {
              // The setup expired: back to "Turn on", with the message, to start again.
              if (answer.reason !== "setup-expired" && answer.reason !== "no-setup") return false;
              setSetup(null);
              setMessage(answer);
              return true;
            }}
            pending={pending}
            run={run}
          />
        </div>
        <button type="button" className="mt-4 text-sm text-muted underline" onClick={() => setSetup(null)}>
          Cancel
        </button>
      </section>
    );
  }

  if (!status.enabled) {
    return (
      <section className={card}>
        <h2 className="font-semibold">Two-factor authentication is off</h2>
        <p className="mt-1 text-sm text-muted">Add a code from your phone to your password, so a stolen password isn&apos;t enough.</p>
        <button
          type="button"
          className={`${button} mt-4`}
          disabled={pending}
          onClick={() =>
            run(async () => {
              const answer = await startTwoFactorSetup();
              if (answer.error) setMessage(answer);
              else setSetup(answer);
            })
          }
        >
          Turn on two-factor authentication
        </button>
        <Problem result={message} />
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className="font-semibold">
          Two-factor authentication is on{" "}
          <span className="ml-1 rounded-full bg-emerald-50 px-2.5 py-0.5 align-middle text-xs font-medium text-emerald-700">On</span>
        </h2>
        <p className="mt-1 text-sm text-muted">
          Signing in needs your password and a code from your app. Backup codes left:{" "}
          <strong data-testid="backup-codes-left" className="text-ink">
            {status.backupCodesLeft}
          </strong>
          {status.backupCodesLeft <= 3 && " (running low: make new ones)"}
        </p>
        {status.lockedUntil && (
          <p className="mt-2 text-sm text-amber-800">Locked after too many wrong codes, until {new Date(status.lockedUntil).toLocaleTimeString()}.</p>
        )}
      </section>
      <section className={card}>
        <h2 className="font-semibold">New backup codes</h2>
        <p className="mb-3 mt-1 text-sm text-muted">Replaces all your backup codes. Needs a code from your app.</p>
        <CodeForm label="Code from the app" submit="Make new codes" action={regenerateBackupCodes} onDone={(answer) => setCodes(answer.backupCodes)} pending={pending} run={run} />
      </section>
      <section className={card}>
        <h2 className="font-semibold">Turn off</h2>
        <p className="mb-3 mt-1 text-sm text-muted">Signing in will need only your password again.</p>
        <CodeForm label="App code or backup code" submit="Turn off" action={disableTwoFactor} onDone={finish} pending={pending} run={run} />
      </section>
    </div>
  );
}
