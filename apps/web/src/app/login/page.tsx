import { DEMO_PERSONAS } from "@/lib/auth/session";
import { LoginClient } from "./LoginClient";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const demoMode = process.env.VERIWARD_DEMO_MODE === "true";
  return <LoginClient demoMode={demoMode} personas={DEMO_PERSONAS} />;
}
