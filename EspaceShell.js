"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { EcranVerrou } from "./Verrou";
import {
  codeActif,
  delaiVerrou,
  deverrouillerSession,
  estDeverrouille,
  noterSortie,
  retirerCode,
  retourDoitVerrouiller,
  verrouillerSession,
} from "../lib/verrouillage";

const CLE = "theme-espace";
const FONDS = { clair: "#f3f5f1", sombre: "#121a16" };

// ---------- Apparence (clair / sombre) ----------
const ThemeContext = createContext({ preference: "auto", changer: () => {} });
export function useTheme() {
  return useContext(ThemeContext);
}

// ---------- Boîte de confirmation (remplace la fenêtre du navigateur) ----------
// Utilisation : const confirmer = useConfirmation();
//               if (!(await confirmer("Supprimer ?", { ok: "Supprimer", danger: true }))) return;
const ConfirmationContext = createContext(async () => false);
export function useConfirmation() {
  return useContext(ConfirmationContext);
}

// ---------- Verrouillage par code ----------
const VerrouContext = createContext({
  userId: null,
  codeActif: false,
  rafraichir: () => {},
  verrouiller: () => {},
  oubli: async () => {},
});
export function useVerrouillage() {
  return useContext(VerrouContext);
}

function resoudre(pref) {
  if (pref === "clair" || pref === "sombre") return pref;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair";
}

export default function EspaceShell({ children }) {
  const router = useRouter();
  const chemin = usePathname();
  const [preference, setPreference] = useState("auto");
  const [theme, setTheme] = useState("clair");
  const [pret, setPret] = useState(false);
  const [userId, setUserId] = useState(null);
  const [aCode, setACode] = useState(false);
  const [verrouille, setVerrouille] = useState(false);
  const [dialogue, setDialogue] = useState(null);

  // Au chargement : choix d'apparence, connexion et verrouillage
  useEffect(() => {
    let pref = "auto";
    try {
      const v = localStorage.getItem(CLE);
      if (v === "clair" || v === "sombre" || v === "auto") pref = v;
    } catch {}
    setPreference(pref);
    setTheme(resoudre(pref));

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace("/connexion");
        return;
      }
      const id = session.user.id;
      const actif = codeActif(id);
      if (!actif) deverrouillerSession();
      setUserId(id);
      setACode(actif);
      setVerrouille(actif && !estDeverrouille());
      setPret(true);
    });
  }, [router]);

  // Mode automatique : suivre le réglage du téléphone
  useEffect(() => {
    if (preference !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const maj = () => setTheme(mq.matches ? "sombre" : "clair");
    mq.addEventListener("change", maj);
    return () => mq.removeEventListener("change", maj);
  }, [preference]);

  // Fond derrière la page
  useEffect(() => {
    document.body.style.backgroundColor = FONDS[theme];
    return () => {
      document.body.style.backgroundColor = "";
    };
  }, [theme]);

  // Verrouillage automatique quand on quitte l'application
  useEffect(() => {
    if (!userId) return;
    function sortie() {
      noterSortie();
    }
    function retour() {
      if (!codeActif(userId)) return;
      if (retourDoitVerrouiller(delaiVerrou(userId))) {
        verrouillerSession();
        setVerrouille(true);
      }
    }
    function visibilite() {
      if (document.visibilityState === "hidden") sortie();
      else retour();
    }
    document.addEventListener("visibilitychange", visibilite);
    window.addEventListener("pagehide", sortie);
    return () => {
      document.removeEventListener("visibilitychange", visibilite);
      window.removeEventListener("pagehide", sortie);
    };
  }, [userId]);

  // Boîte de confirmation : touche Échap = annuler
  useEffect(() => {
    if (!dialogue) return;
    function touche(e) {
      if (e.key === "Escape") fermer(false);
    }
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  function changer(pref) {
    setPreference(pref);
    setTheme(resoudre(pref));
    try {
      localStorage.setItem(CLE, pref);
    } catch {}
  }

  const confirmer = useCallback(
    (message, options = {}) =>
      new Promise((resoudre) => setDialogue({ message, ...options, resoudre })),
    []
  );

  function fermer(valeur) {
    if (dialogue) dialogue.resoudre(valeur);
    setDialogue(null);
  }

  const rafraichir = useCallback(() => setACode(codeActif(userId)), [userId]);
  const verrouiller = useCallback(() => {
    verrouillerSession();
    setVerrouille(true);
  }, []);
  const oubli = useCallback(async () => {
    await supabase.auth.signOut();
    if (userId) retirerCode(userId);
    verrouillerSession();
    router.replace("/connexion");
  }, [userId, router]);

  const courant = (debut) => (chemin && chemin.startsWith(debut) ? "page" : undefined);
  const accueil = chemin === "/tableau-de-bord" ? "page" : undefined;

  const icone = (contenu) => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true">
      {contenu}
    </svg>
  );

  return (
    <ThemeContext.Provider value={{ preference, changer }}>
      <ConfirmationContext.Provider value={confirmer}>
        <VerrouContext.Provider value={{ userId, codeActif: aCode, rafraichir, verrouiller, oubli }}>
          <div className="espace" data-theme={theme}>
            {pret ? (
              <>
                <div
                  style={verrouille ? { visibility: "hidden" } : undefined}
                  aria-hidden={verrouille ? true : undefined}
                >
                  {children}
                  <nav className="barre" aria-label="Navigation principale">
                    <Link href="/tableau-de-bord" aria-current={accueil}>
                      {icone(<>
                        <path d="M3 11l9-8 9 8" />
                        <path d="M5 10v10h5v-6h4v6h5V10" />
                      </>)}
                      Accueil
                    </Link>
                    <Link href="/devis" aria-current={courant("/devis")}>
                      {icone(<>
                        <path d="M6 3h9l4 4v14H6z" />
                        <path d="M14 3v5h5" />
                        <path d="M9 13h7" />
                        <path d="M9 17h7" />
                      </>)}
                      Devis
                    </Link>
                    <Link href="/clients" aria-current={courant("/clients")}>
                      {icone(<>
                        <circle cx="9" cy="8" r="3.2" />
                        <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
                        <circle cx="17" cy="9" r="2.5" />
                        <path d="M17 14c2.5 0 4.5 2 4.5 4.5" />
                      </>)}
                      Clients
                    </Link>
                    <Link href="/catalogue" aria-current={courant("/catalogue")}>
                      {icone(<>
                        <path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z" />
                        <path d="M3 7.5L12 12l9-4.5" />
                        <path d="M12 12v9" />
                      </>)}
                      Catalogue
                    </Link>
                    <Link href="/parametres" aria-current={courant("/parametres")}>
                      {icone(<>
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
                      </>)}
                      Paramètres
                    </Link>
                  </nav>
                </div>

                {verrouille && (
                  <EcranVerrou
                    userId={userId}
                    onDeverrouille={() => setVerrouille(false)}
                    onOubli={oubli}
                  />
                )}
              </>
            ) : (
              <main className="page"><p>Chargement…</p></main>
            )}

            {dialogue && (
              <div className="voile" onClick={() => fermer(false)}>
                <div
                  className="dialogue"
                  role="alertdialog"
                  aria-modal="true"
                  aria-describedby="texte-dialogue"
                  onClick={(e) => e.stopPropagation()}
                >
                  {dialogue.titre && <h2>{dialogue.titre}</h2>}
                  <p id="texte-dialogue">{dialogue.message}</p>
                  <div className="dialogue-boutons">
                    <button type="button" className="bouton secondaire"
                      onClick={() => fermer(false)} autoFocus>
                      Annuler
                    </button>
                    <button type="button"
                      className={`bouton ${dialogue.danger ? "danger-plein" : ""}`}
                      onClick={() => fermer(true)}>
                      {dialogue.ok || "OK"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </VerrouContext.Provider>
      </ConfirmationContext.Provider>
    </ThemeContext.Provider>
  );
}
