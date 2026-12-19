"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EspaceShell, { useConfirmation, useVerrouillage } from "../../../components/EspaceShell";
import { PavePin } from "../../../components/Verrou";
import {
  definirCode,
  definirDelai,
  delaiVerrou,
  deverrouillerSession,
  longueurCode,
  retirerCode,
  verifierCode,
} from "../../../lib/verrouillage";

const DELAIS = [
  { valeur: 0, titre: "Immédiatement", detail: "Dès que vous quittez l'application" },
  { valeur: 60, titre: "Après 1 minute", detail: "Pratique pour partager un PDF puis revenir" },
  { valeur: 300, titre: "Après 5 minutes", detail: "Moins strict" },
];

function Contenu() {
  const { userId, codeActif: actif, rafraichir, verrouiller, oubli } = useVerrouillage();
  const confirmer = useConfirmation();

  const [mode, setMode] = useState(null); // null | "changer" | "desactiver" | "creer"
  const [etape, setEtape] = useState("choix"); // pour "creer" : choix | saisie | confirmation
  const [longueur, setLongueur] = useState(4);
  const [premier, setPremier] = useState("");
  const [valeur, setValeur] = useState("");
  const [message, setMessage] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [delai, setDelai] = useState(0);

  useEffect(() => {
    if (userId) setDelai(delaiVerrou(userId));
  }, [userId, actif]);

  const vue = mode ?? (actif ? "menu" : "creer");
  const longueurSaisie = vue === "changer" || vue === "desactiver" ? longueurCode(userId) : longueur;
  const saisieActive =
    vue === "changer" ||
    vue === "desactiver" ||
    (vue === "creer" && (etape === "saisie" || etape === "confirmation"));

  // Dès que le code est complet
  useEffect(() => {
    if (!saisieActive || occupe || valeur.length !== longueurSaisie) return;
    (async () => {
      // Création : 1re saisie
      if (vue === "creer" && etape === "saisie") {
        setPremier(valeur);
        setValeur("");
        setEtape("confirmation");
        setMessage(null);
        return;
      }
      // Création : confirmation
      if (vue === "creer" && etape === "confirmation") {
        if (valeur !== premier) {
          setValeur("");
          setPremier("");
          setEtape("saisie");
          setMessage({ type: "erreur", texte: "Les deux codes ne correspondent pas. Recommencez." });
          return;
        }
        setOccupe(true);
        await definirCode(userId, valeur);
        deverrouillerSession();
        rafraichir();
        setOccupe(false);
        setValeur("");
        setPremier("");
        setMode(null);
        setEtape("choix");
        setMessage({ type: "ok", texte: "Code de verrouillage enregistré." });
        return;
      }
      // Changer ou désactiver : on vérifie d'abord le code actuel
      setOccupe(true);
      const r = await verifierCode(userId, valeur);
      setOccupe(false);
      setValeur("");
      if (!r.ok) {
        if (r.bloque) {
          setMessage({ type: "erreur", texte: "Trop d'essais : vous allez être déconnecté." });
          setTimeout(oubli, 1800);
          return;
        }
        setMessage({
          type: "erreur",
          texte: `Code incorrect. ${r.restants} essai${r.restants > 1 ? "s" : ""} restant${r.restants > 1 ? "s" : ""}.`,
        });
        return;
      }
      if (vue === "changer") {
        setMode("creer");
        setEtape("choix");
        setMessage(null);
        return;
      }
      const oui = await confirmer(
        "Désactiver le code de verrouillage ? Votre espace ne sera plus protégé par un code.",
        { ok: "Désactiver", danger: true }
      );
      setMode(null);
      if (oui) {
        retirerCode(userId);
        rafraichir();
        setMessage({ type: "ok", texte: "Code de verrouillage désactivé." });
      }
    })();
  }, [valeur]);

  function annuler() {
    setMode(null);
    setEtape("choix");
    setValeur("");
    setPremier("");
    setMessage(null);
  }

  function choisirDelai(d) {
    definirDelai(userId, d);
    setDelai(d);
  }

  const retour = (
    <Link href="/parametres" className="retour">‹ Paramètres</Link>
  );
  const alerte = message && <div className={`message ${message.type}`}>{message.texte}</div>;

  return (
    <main className="page">
      {retour}
      <h1>Code de verrouillage</h1>

      {/* ---------- Menu (code actif) ---------- */}
      {vue === "menu" && (
        <>
          <p className="sous-titre">
            Votre espace est protégé par un code à {longueurCode(userId)} chiffres.
          </p>
          {alerte}

          <div className="carte">
            <h2 style={{ marginTop: 0 }}>Verrouiller</h2>
            <div role="radiogroup" aria-label="Délai de verrouillage">
              {DELAIS.map((d) => (
                <label key={d.valeur} className="choix">
                  <input type="radio" name="delai" checked={delai === d.valeur}
                    onChange={() => choisirDelai(d.valeur)} />
                  <span>
                    <strong>{d.titre}</strong>
                    <small>{d.detail}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <button type="button" className="bouton" onClick={verrouiller}>
            Verrouiller maintenant
          </button>
          <button type="button" className="bouton secondaire"
            onClick={() => { setMessage(null); setValeur(""); setMode("changer"); }}>
            Changer le code
          </button>
          <button type="button" className="bouton danger"
            onClick={() => { setMessage(null); setValeur(""); setMode("desactiver"); }}>
            Désactiver le code
          </button>
        </>
      )}

      {/* ---------- Vérification du code actuel ---------- */}
      {(vue === "changer" || vue === "desactiver") && (
        <>
          <p className="sous-titre">Entrez votre code actuel pour continuer.</p>
          <div style={{ textAlign: "center" }}>
            <PavePin valeur={valeur} longueur={longueurSaisie} onChange={setValeur} desactive={occupe} />
          </div>
          {alerte}
          <button type="button" className="bouton secondaire" onClick={annuler}>Annuler</button>
        </>
      )}

      {/* ---------- Création d'un code ---------- */}
      {vue === "creer" && etape === "choix" && (
        <>
          <p className="sous-titre">
            Choisissez un code à 4 ou 5 chiffres. Il sera demandé à chaque fois que
            vous rouvrez l'application.
          </p>
          {alerte}
          <div className="carte">
            <div role="radiogroup" aria-label="Longueur du code">
              {[4, 5].map((n) => (
                <label key={n} className="choix">
                  <input type="radio" name="longueur" checked={longueur === n}
                    onChange={() => setLongueur(n)} />
                  <span><strong>{n} chiffres</strong></span>
                </label>
              ))}
            </div>
          </div>
          <button type="button" className="bouton"
            onClick={() => { setMessage(null); setValeur(""); setEtape("saisie"); }}>
            Continuer
          </button>
          {actif ? (
            <button type="button" className="bouton secondaire" onClick={annuler}>Annuler</button>
          ) : (
            <Link href="/parametres" className="bouton secondaire">Plus tard</Link>
          )}
        </>
      )}

      {vue === "creer" && (etape === "saisie" || etape === "confirmation") && (
        <>
          <p className="sous-titre">
            {etape === "saisie"
              ? `Choisissez votre code à ${longueur} chiffres.`
              : "Saisissez-le une seconde fois pour confirmer."}
          </p>
          <div style={{ textAlign: "center" }}>
            <PavePin valeur={valeur} longueur={longueur} onChange={setValeur} desactive={occupe} />
          </div>
          {alerte}
          <button type="button" className="bouton secondaire"
            onClick={() => { setValeur(""); setPremier(""); setMessage(null); setEtape("choix"); }}>
            Retour
          </button>
        </>
      )}

      <div className="carte" style={{ marginTop: 24 }}>
        <h2 style={{ marginTop: 0 }}>Bon à savoir</h2>
        <p>
          L'espace se verrouille quand vous quittez ou fermez l'application, selon
          le délai choisi.
        </p>
        <p>
          Le code est enregistré sur ce téléphone uniquement, sous une forme
          protégée. Après 5 erreurs, vous êtes déconnecté et devez saisir votre
          mot de passe.
        </p>
        <p>
          Code oublié : appuyez sur « Code oublié ? » sur l'écran de verrouillage,
          reconnectez-vous avec votre mot de passe, puis choisissez un nouveau code.
        </p>
      </div>
    </main>
  );
}

export default function PageCode() {
  return (
    <EspaceShell>
      <Contenu />
    </EspaceShell>
  );
}
