import { redirect } from "next/navigation";
import { getTicket, safeReturnPath } from "@/lib/session";
import { SecondStepForm } from "./SecondStepForm";

export const metadata = { title: "Two-factor sign-in" };

/** The second sign-in step. Only reachable with the ticket the right password gave. */
export default async function SecondStepPage({ searchParams }) {
  const next = safeReturnPath((await searchParams).next);
  if (!(await getTicket())) redirect(`/login?next=${encodeURIComponent(next)}`);
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <h1 className="text-2xl font-semibold">Enter your code</h1>
      <p className="text-sm text-muted">
        Open your authenticator app and enter the 6-digit code for Package Playground. No phone? Use one of your backup
        codes.
      </p>
      <SecondStepForm next={next} />
    </div>
  );
}
