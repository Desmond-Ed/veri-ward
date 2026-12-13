import type { Metadata } from "next";
import { DEMO_PERSONAS } from "@/lib/auth/session";
import { LoginClient } from "./LoginClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to VeriWard or launch an instant multi-tenant clinic demo persona to test PostgreSQL FORCE RLS and RBAC.",
};

export default function LoginPage() {
  const demoMode = process.env.VERIWARD_DEMO_MODE === "true";
  return <LoginClient demoMode={demoMode} personas={DEMO_PERSONAS} />;
}
