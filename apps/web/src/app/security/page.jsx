import { apiAsUser, requireAccount } from "@/lib/session";
import { TwoFactorSettings } from "./TwoFactorSettings";

export const metadata = { title: "Security" };

export default async function SecurityPage() {
  await requireAccount("/security");
  const { twoFactor } = await apiAsUser("/api/security");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Security</h1>
        <p className="mt-1 text-sm text-muted">
          Built with <code className="font-mono">two-factor-kit</code>: authenticator apps, codes that work once, backup
          codes and a lockout after wrong codes, with the secrets encrypted in MongoDB.
        </p>
      </div>
      <TwoFactorSettings status={twoFactor} />
    </div>
  );
}
