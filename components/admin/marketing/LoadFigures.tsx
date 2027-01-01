"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminRequest } from "../api";

/** For the figures read before Meta and Wix are connected. */
export default function LoadFigures() {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; message: string; failed: boolean }>({ busy: false, message: "", failed: false });

  const load = async (file: File) => {
    setState({ busy: true, message: "", failed: false });
    let body: unknown;
    try {
      body = JSON.parse(await file.text());
    } catch {
      return setState({ busy: false, message: "Ce fichier n’est pas un fichier de chiffres.", failed: true });
    }
    const { status } = await adminRequest("marketing", "PUT", body);
    if (status === 200) router.refresh();
    setState({
      busy: false,
      failed: status !== 200,
      message:
        status === 200 ? "Chiffres chargés."
        : status === 400 ? "Ce fichier n’a pas la forme attendue. Rien n’a été changé."
        : "Le chargement n’a pas abouti. Réessayez.",
    });
  };

  return (
    <div>
      <label className="btn btn-quiet relative text-sm font-normal focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-copper">
        {state.busy ? "Chargement…" : "Charger un fichier de chiffres"}
        <input
          type="file"
          accept="application/json,.json"
          disabled={state.busy}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
      </label>
      <p role="status" className={`mt-2 text-sm ${state.failed ? "text-danger" : "text-muted"}`}>{state.message}</p>
    </div>
  );
}
