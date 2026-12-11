"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { TABS_VISIBLES } from "@/components/BottomNav";

// Événement non standard émis par Chrome/Android quand l'app est installable.
type EvenementInstallation = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

// Fermeture valable pour la session en cours seulement :
// le bandeau réapparaît à la prochaine visite / connexion.
const CLE_FERMETURE = "ra_install_ferme";

function estMobile() {
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPad récent
}

function estIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function dejaInstallee() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function lireFermeture() {
  try {
    return sessionStorage.getItem(CLE_FERMETURE) === "1";
  } catch {
    return false;
  }
}

export function InvitationInstallation() {
  const pathname = usePathname();
  const [evenement, setEvenement] = useState<EvenementInstallation | null>(null);
  const [modeIOS, setModeIOS] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!estMobile() || dejaInstallee() || lireFermeture()) return;

    // iPhone / iPad : pas d'installation automatique possible → guide manuel.
    if (estIOS()) {
      setModeIOS(true);
      const t = setTimeout(() => setVisible(true), 2500);
      return () => clearTimeout(t);
    }

    // Android : on intercepte l'invite native pour la déclencher depuis notre bouton.
    const surInstallable = (e: Event) => {
      e.preventDefault();
      setEvenement(e as EvenementInstallation);
      setVisible(true);
    };
    const surInstallee = () => {
      setVisible(false);
      setEvenement(null);
    };
    window.addEventListener("beforeinstallprompt", surInstallable);
    window.addEventListener("appinstalled", surInstallee);
    return () => {
      window.removeEventListener("beforeinstallprompt", surInstallable);
      window.removeEventListener("appinstalled", surInstallee);
    };
  }, []);

  if (!visible) return null;

  const fermer = () => {
    try {
      sessionStorage.setItem(CLE_FERMETURE, "1");
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  const installer = async () => {
    if (!evenement) return;
    await evenement.prompt();
    await evenement.userChoice.catch(() => null);
    // L'invite native ne peut servir qu'une fois.
    setEvenement(null);
    setVisible(false);
  };

  // Au-dessus de la barre d'onglets quand elle est affichée.
  const avecBarre = TABS_VISIBLES.includes(pathname);

  return (
    <div
      role="dialog"
      aria-label="Installer l'application Rose Annonce"
      className="fixed inset-x-3 z-[60] md:hidden"
      style={{
        bottom: avecBarre
          ? "calc(env(safe-area-inset-bottom) + 76px)"
          : "calc(env(safe-area-inset-bottom) + 12px)",
      }}
    >
      <div className="rounded-carte border border-bordure bg-carte p-3.5 shadow-lg shadow-foret-fonce/15">
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-champ" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium text-principal">Installez l'app Rose Annonce</p>
            <p className="mt-0.5 text-[13px] leading-snug text-secondaire">
              Accès en 1 clic depuis votre écran d'accueil, plus rapide et sans passer par le navigateur.
            </p>
          </div>
          <button
            onClick={fermer}
            aria-label="Fermer"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-pill text-tertiaire"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {modeIOS ? (
          // Guide iPhone : Safari n'autorise pas l'installation par bouton.
          <ol className="mt-3 space-y-2 rounded-champ bg-tint-succes px-3 py-2.5 text-[13px] text-texte-succes">
            <li className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-pill bg-carte text-[11px] font-medium">1</span>
              Touchez <Share className="h-4 w-4 shrink-0" aria-label="Partager" /> <b className="font-medium">Partager</b> en bas de l'écran
            </li>
            <li className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-pill bg-carte text-[11px] font-medium">2</span>
              Puis <SquarePlus className="h-4 w-4 shrink-0" /> <b className="font-medium">Sur l'écran d'accueil</b>
            </li>
          </ol>
        ) : (
          <div className="mt-3 flex gap-2">
            <button
              onClick={fermer}
              className="flex-1 rounded-champ border border-bordure-forte py-2.5 text-sm font-medium text-secondaire"
            >
              Plus tard
            </button>
            <button
              onClick={installer}
              className="flex flex-[1.4] items-center justify-center gap-1.5 rounded-champ bg-feuille py-2.5 text-sm font-medium text-sur-vert"
            >
              <Download className="h-4 w-4" strokeWidth={2.2} />
              Installer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
