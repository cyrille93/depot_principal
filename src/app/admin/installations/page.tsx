import { redirect } from "next/navigation";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ChevronLeft, Smartphone } from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Toutes les dates sont calculées à l'heure du Cameroun.
const FUSEAU = "Africa/Douala";
const DECALAGE_MS = 60 * 60 * 1000; // UTC+1, sans heure d'été

type Granularite = "jour" | "semaine" | "mois" | "annee";
const UNITES: Record<Granularite, string> = { jour: "day", semaine: "week", mois: "month", annee: "year" };
const LIBELLES: Record<Granularite, string> = { jour: "Jour", semaine: "Semaine", mois: "Mois", annee: "Année" };

type SP = { gran?: string; du?: string; au?: string; plateforme?: string };

type Tuiles = { total: number; jour: number; semaine: number; mois: number; annee: number };
type Ligne = { periode: Date; total: number; android: number; ios: number };

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Date du jour (AAAA-MM-JJ) à l'heure du Cameroun, décalée de n jours / mois.
function dateLocale(decalJours = 0, decalMois = 0): string {
  const d = new Date(Date.now() + DECALAGE_MS);
  d.setUTCMonth(d.getUTCMonth() + decalMois);
  d.setUTCDate(d.getUTCDate() + decalJours);
  return d.toISOString().slice(0, 10);
}

function debutParDefaut(gran: Granularite): string {
  if (gran === "jour") return dateLocale(-29);
  if (gran === "semaine") return dateLocale(-7 * 11);
  if (gran === "mois") return dateLocale(0, -11).slice(0, 8) + "01";
  return "2026-01-01";
}

function libellePeriode(d: Date, gran: Granularite): string {
  const opt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(d);
  if (gran === "jour") return opt({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (gran === "semaine") return `Sem. du ${opt({ day: "numeric", month: "short", year: "numeric" })}`;
  if (gran === "mois") return opt({ month: "long", year: "numeric" });
  return opt({ year: "numeric" });
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  if (session.user.role !== "ADMIN") redirect("/");

  const sp = await searchParams;
  const gran: Granularite = (["jour", "semaine", "mois", "annee"] as const).includes(sp.gran as Granularite)
    ? (sp.gran as Granularite)
    : "jour";
  const plateforme = sp.plateforme === "ANDROID" || sp.plateforme === "IOS" ? sp.plateforme : "";
  let du = sp.du && RE_DATE.test(sp.du) ? sp.du : debutParDefaut(gran);
  let au = sp.au && RE_DATE.test(sp.au) ? sp.au : dateLocale();
  if (du > au) [du, au] = [au, du];

  const unite = UNITES[gran];
  const filtrePlateforme = plateforme
    ? Prisma.sql`AND "plateforme"::text = ${plateforme}`
    : Prisma.empty;
  const heureLocale = Prisma.sql`(("premiereOuverture" AT TIME ZONE 'UTC') AT TIME ZONE ${FUSEAU})`;

  // Compteurs fixes : aujourd'hui, cette semaine, ce mois, cette année, total.
  const tuilesReq = db.$queryRaw<Tuiles[]>`
    WITH t AS (
      SELECT ${heureLocale} AS loc, (now() AT TIME ZONE ${FUSEAU}) AS maintenant
      FROM "InstallationApp"
      WHERE TRUE ${filtrePlateforme}
    )
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE loc >= date_trunc('day', maintenant))::int AS jour,
      COUNT(*) FILTER (WHERE loc >= date_trunc('week', maintenant))::int AS semaine,
      COUNT(*) FILTER (WHERE loc >= date_trunc('month', maintenant))::int AS mois,
      COUNT(*) FILTER (WHERE loc >= date_trunc('year', maintenant))::int AS annee
    FROM t`;

  // Série par période (jour / semaine / mois / année), périodes vides incluses.
  const serieReq = db.$queryRaw<Ligne[]>`
    WITH series AS (
      SELECT generate_series(
        date_trunc(${unite}, ${du}::timestamp),
        date_trunc(${unite}, ${au}::timestamp),
        (${"1 " + unite})::interval
      ) AS periode
    ),
    inst AS (
      SELECT date_trunc(${unite}, ${heureLocale}) AS periode, "plateforme"::text AS plateforme
      FROM "InstallationApp"
      WHERE ${heureLocale} >= ${du}::timestamp
        AND ${heureLocale} < (${au}::timestamp + interval '1 day')
        ${filtrePlateforme}
    )
    SELECT s.periode,
      COUNT(i.periode)::int AS total,
      COUNT(i.periode) FILTER (WHERE i.plateforme = 'ANDROID')::int AS android,
      COUNT(i.periode) FILTER (WHERE i.plateforme = 'IOS')::int AS ios
    FROM series s
    LEFT JOIN inst i ON i.periode = s.periode
    GROUP BY s.periode
    ORDER BY s.periode DESC`;

  let tuiles: Tuiles = { total: 0, jour: 0, semaine: 0, mois: 0, annee: 0 };
  let lignes: Ligne[] = [];
  let erreur = false;
  try {
    const [t, s] = await Promise.all([tuilesReq, serieReq]);
    tuiles = t[0] ?? tuiles;
    lignes = s;
  } catch {
    erreur = true; // ex. migration pas encore appliquée
  }

  const totalPeriode = lignes.reduce((a, l) => a + l.total, 0);
  const totalAndroid = lignes.reduce((a, l) => a + l.android, 0);
  const totalIos = lignes.reduce((a, l) => a + l.ios, 0);
  const max = Math.max(1, ...lignes.map((l) => l.total));

  const chip = (actif: boolean) =>
    `rounded-pill px-3 py-1 text-xs font-medium ${actif ? "bg-feuille text-sur-vert" : "border border-bordure text-secondaire"}`;
  const lienGran = (g: Granularite) =>
    `/admin/installations?gran=${g}${plateforme ? `&plateforme=${plateforme}` : ""}`;

  const cartes = [
    { label: "Aujourd'hui", valeur: tuiles.jour },
    { label: "Cette semaine", valeur: tuiles.semaine },
    { label: "Ce mois", valeur: tuiles.mois },
    { label: "Cette année", valeur: tuiles.annee },
    { label: "Total", valeur: tuiles.total },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-5">
      <Link href="/admin" className="mb-4 inline-flex items-center gap-1 text-sm text-action-verte">
        <ChevronLeft className="h-4 w-4" /> Admin
      </Link>
      <h1 className="flex items-center gap-2 text-xl font-medium text-principal">
        <Smartphone className="h-5 w-5 text-action-verte" /> Installations de l'application
      </h1>
      <p className="mt-1 text-sm text-secondaire">
        Appareils ayant ouvert l'app depuis l'écran d'accueil — comptage anonyme, heure du Cameroun.
      </p>

      {erreur && (
        <div className="mt-4 rounded-carte border border-bordure bg-neutre p-3 text-sm text-secondaire">
          Statistiques indisponibles : la migration « installations_app » n'est peut-être pas encore appliquée.
        </div>
      )}

      {/* Compteurs fixes */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {cartes.map((c) => (
          <div key={c.label} className="rounded-carte border border-bordure bg-carte p-3.5">
            <div className="text-2xl font-medium text-principal">{c.valeur}</div>
            <div className="mt-0.5 text-xs text-secondaire">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Filtres */}
      <section className="mt-5 rounded-carte border border-bordure bg-carte p-4">
        <div className="text-xs font-medium text-secondaire">Regrouper par</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(Object.keys(LIBELLES) as Granularite[]).map((g) => (
            <Link key={g} href={lienGran(g)} className={chip(gran === g)}>
              {LIBELLES[g]}
            </Link>
          ))}
        </div>

        <form method="get" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input type="hidden" name="gran" value={gran} />
          <label className="text-xs text-secondaire">
            Du
            <input type="date" name="du" defaultValue={du}
              className="mt-1 w-full rounded-champ border border-bordure bg-carte px-2.5 py-2 text-sm text-principal" />
          </label>
          <label className="text-xs text-secondaire">
            Au
            <input type="date" name="au" defaultValue={au}
              className="mt-1 w-full rounded-champ border border-bordure bg-carte px-2.5 py-2 text-sm text-principal" />
          </label>
          <label className="col-span-2 text-xs text-secondaire sm:col-span-1">
            Plateforme
            <select name="plateforme" defaultValue={plateforme}
              className="mt-1 w-full rounded-champ border border-bordure bg-carte px-2.5 py-2 text-sm text-principal">
              <option value="">Toutes</option>
              <option value="ANDROID">Android</option>
              <option value="IOS">iPhone</option>
            </select>
          </label>
          <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
            <button type="submit" className="flex-1 rounded-champ bg-feuille py-2 text-sm font-medium text-sur-vert">
              Filtrer
            </button>
            <Link href={`/admin/installations?gran=${gran}`} className="py-2 text-xs text-action-verte">
              Réinitialiser
            </Link>
          </div>
        </form>
      </section>

      {/* Résumé de la période */}
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <span className="rounded-pill bg-tint-succes px-3 py-1 font-medium text-texte-succes">
          {totalPeriode} sur la période
        </span>
        <span className="rounded-pill bg-pill-fond px-3 py-1 text-pill-texte">Android : {totalAndroid}</span>
        <span className="rounded-pill bg-pill-fond px-3 py-1 text-pill-texte">iPhone : {totalIos}</span>
      </div>

      {/* Détail par période */}
      <ul className="mt-3 divide-y divide-bordure rounded-carte border border-bordure bg-carte">
        {lignes.length === 0 && <li className="p-4 text-sm text-tertiaire">Aucune donnée.</li>}
        {lignes.map((l) => (
          <li key={new Date(l.periode).toISOString()} className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm capitalize text-principal">{libellePeriode(new Date(l.periode), gran)}</span>
              <span className="text-sm font-medium text-principal">{l.total}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-pill bg-neutre">
                <div className="h-full rounded-pill bg-feuille" style={{ width: `${(l.total / max) * 100}%` }} />
              </div>
              <span className="w-24 text-right text-[11px] text-tertiaire">
                {l.android} Android · {l.ios} iPhone
              </span>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-[11px] leading-relaxed text-tertiaire">
        Une installation est comptée à la 1re ouverture de l'app sur un appareil. Les personnes qui avaient déjà
        installé l'app avant la mise en place du compteur sont comptées le jour de leur prochaine ouverture.
      </p>
    </main>
  );
}
