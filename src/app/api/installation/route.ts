import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const PLATEFORMES = ["ANDROID", "IOS", "AUTRE"] as const;
type Plateforme = (typeof PLATEFORMES)[number];

// Enregistre l'ouverture de l'app installée (mode écran d'accueil).
// Anonyme : un identifiant aléatoire par appareil, aucune donnée nominative.
export async function POST(request: Request) {
  let appareilId = "";
  let plateforme: Plateforme = "AUTRE";
  try {
    const body = await request.json();
    appareilId = String(body?.id ?? "").slice(0, 64);
    const p = String(body?.plateforme ?? "").toUpperCase();
    if ((PLATEFORMES as readonly string[]).includes(p)) plateforme = p as Plateforme;
  } catch {
    /* corps illisible */
  }
  if (!appareilId) return NextResponse.json({ ok: false }, { status: 200 });

  try {
    await db.installationApp.upsert({
      where: { appareilId },
      create: { appareilId, plateforme },
      update: { derniereOuverture: new Date(), nbOuvertures: { increment: 1 } },
    });
  } catch {
    /* une statistique ne doit jamais bloquer l'utilisateur */
  }
  return NextResponse.json({ ok: true });
}
