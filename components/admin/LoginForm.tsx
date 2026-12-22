"use client";

import { useState } from "react";
import type { LoginError } from "@/lib/admin/types";
import { adminRequest } from "./api";

export default function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const { status, data } = await adminRequest<LoginError>("login", "POST", {
      email: form.get("email"),
      password: form.get("password"),
    });
    if (status === 204) return window.location.assign("/admin");
    setBusy(false);
    if (data?.error === "invalid_credentials") setError("E-mail ou mot de passe incorrect.");
    else if (data?.error === "too_many_attempts")
      setError(`Trop d’essais. Réessayez dans ${Math.max(1, Math.ceil(data.retryAfterSeconds / 60))} min.`);
    else setError("La connexion est indisponible pour le moment.");
  }

  // method="post" keeps the password out of the address if the script has not loaded.
  return (
    <form method="post" onSubmit={submit} className="panel mt-6 space-y-4 p-6">
      <label className="block">
        <span className="text-sm">E-mail</span>
        <input name="email" type="email" autoComplete="username" required className="field mt-1" />
      </label>
      <label className="block">
        <span className="text-sm">Mot de passe</span>
        <input name="password" type="password" autoComplete="current-password" required className="field mt-1" />
      </label>
      <p role="alert" className="text-danger empty:hidden">{error}</p>
      <button className="btn btn-main w-full" disabled={busy}>
        {busy ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
