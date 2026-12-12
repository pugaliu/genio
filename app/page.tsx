import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/lib/db";
import { getSetting } from "@/lib/settings";

// Primeira vez (ninguém concluiu as boas-vindas e não há nenhum vídeo): abre o guia; senão, a aba Ideias.
async function GoHome(): Promise<null> {
  await connection();
  const done = getSetting("onboarding_done") === "1" || (getDb().prepare("SELECT COUNT(*) AS n FROM jobs").get() as { n: number }).n > 0;
  redirect(done ? "/ideias" : "/bem-vindo");
}

export default function Home() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Abrindo…</p>}>
      <GoHome />
    </Suspense>
  );
}
