/** Calls an admin route. Status 0 = no answer; an expired session goes back to sign-in. */
export async function adminRequest<T>(
  path: string,
  method: "POST" | "PUT" | "DELETE",
  body?: unknown,
): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(`/api/admin/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401 && path !== "login") window.location.assign("/admin/login");
    const text = await res.text();
    return { status: res.status, data: text ? (JSON.parse(text) as T) : null };
  } catch {
    return { status: 0, data: null };
  }
}

/** For a save that got no usable answer. */
export const saveFailure = (status: number) =>
  status === 503
    ? "La base de données est indisponible. Rien n’a été enregistré."
    : "Pas de réponse du serveur. Rechargez la page pour voir ce qui a été enregistré.";
