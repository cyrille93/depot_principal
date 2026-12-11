"use client";

import { useEffect } from "react";

// Compte l'app installée : quand le site est ouvert depuis l'écran d'accueil
// (mode standalone), on envoie un identifiant d'appareil anonyme, une fois par session.
export function SuiviInstallation() {
  useEffect(() => {
    try {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!standalone) return;
      if (sessionStorage.getItem("ra_app_signalee") === "1") return;

      let id = localStorage.getItem("ra_appareil_id") ?? "";
      if (!id) {
        id = crypto.randomUUID?.() ?? String(Date.now()) + Math.random().toString(36).slice(2);
        localStorage.setItem("ra_appareil_id", id);
      }

      const ua = navigator.userAgent;
      const plateforme = /android/i.test(ua)
        ? "ANDROID"
        : /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
          ? "IOS"
          : "AUTRE";

      fetch("/api/installation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, plateforme }),
        keepalive: true,
      })
        .then(() => sessionStorage.setItem("ra_app_signalee", "1"))
        .catch(() => {});
    } catch {
      /* stockage indisponible : on ne compte pas */
    }
  }, []);

  return null;
}
