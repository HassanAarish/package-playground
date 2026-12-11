import { redirect } from "next/navigation";
import { signUp } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { getAccount, safeReturnPath } from "@/lib/session";

export const metadata = { title: "Create an account" };

export default async function SignupPage({ searchParams }) {
  const next = safeReturnPath((await searchParams).next);
  if (await getAccount()) redirect(next);
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <AuthForm action={signUp} mode="signup" next={next} />
    </div>
  );
}
