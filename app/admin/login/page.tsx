import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { getAdminSession } from "@/lib/admin";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (await getAdminSession()) redirect("/admin");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Administration Shabespresso</h1>
      <LoginForm />
    </main>
  );
}
