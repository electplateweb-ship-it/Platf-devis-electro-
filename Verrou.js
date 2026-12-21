"use client";

import { useEffect, useState } from "react";
import { deverrouillerSession, longueurCode, verifierCode } from "../lib/verrouillage";

// Pavé numérique avec les points de saisie (4 ou 5 chiffres)
export function PavePin({ valeur, longueur, onChange, desactive = false }) {
  const touches = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

  function appuyer(t) {
    if (desactive) return;
    if (t === "⌫") onChange(valeur.slice(0, -1));
    else if (t !== "" && valeur.length < longueur) onChange(valeur + t);
  }

  // Clavier physique (ordinateur)
  useEffect(() => {
    function touche(e) {
      if (desactive) return;
      if (/^[0-9]$/.test(e.key)) {
        if (valeur.length < longueur) onChange(valeur + e.key);
      } else if (e.key === "Backspace") {
        onChange(valeur.slice(0, -1));
      }
    }
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [valeur, longueur, desactive, onChange]);

  return (
    <div>
      <div
        className="points"
        role="img"
        aria-label={`${valeur.length} chiffre${valeur.length > 1 ? "s" : ""} saisi${valeur.length > 1 ? "s" : ""} sur ${longueur}`}
      >
        {Array.from({ length: longueur }).map((_, i) => (
          <span key={i} className={`point ${i < valeur.length ? "plein" : ""}`} />
        ))}
      </div>
      <div className="pave">
        {touches.map((t, i) =>
          t === "" ? (
            <span key={i} />
          ) : (
            <button
              type="button"
              key={i}
              className="touche"
              onClick={() => appuyer(t)}
              disabled={desactive}
              aria-label={t === "⌫" ? "Effacer le dernier chiffre" : t}
            >
              {t}
            </button>
          )
        )}
      </div>
    </div>
  );
}

// Écran plein écran affiché quand l'espace est verrouillé
export function EcranVerrou({ userId, onDeverrouille, onOubli }) {
  const longueur = longueurCode(userId);
  const [valeur, setValeur] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    if (valeur.length !== longueur || occupe) return;
    (async () => {
      setOccupe(true);
      const r = await verifierCode(userId, valeur);
      if (r.ok) {
        deverrouillerSession();
        onDeverrouille();
        return;
      }
      setValeur("");
      if (r.bloque) {
        setErreur("Trop d'essais. Vous allez être déconnecté : reconnectez-vous avec votre mot de passe.");
        setTimeout(onOubli, 2200);
        return; // le pavé reste désactivé
      }
      setErreur(
        `Code incorrect. ${r.restants} essai${r.restants > 1 ? "s" : ""} restant${r.restants > 1 ? "s" : ""}.`
      );
      setOccupe(false);
    })();
  }, [valeur]);

  return (
    <div className="verrou" role="dialog" aria-modal="true" aria-labelledby="titre-verrou">
      <div className="verrou-contenu">
        <span className="marque">Devis Électricien</span>
        <h1 id="titre-verrou">Espace verrouillé</h1>
        <p className="sous-titre">Entrez votre code à {longueur} chiffres.</p>

        <PavePin valeur={valeur} longueur={longueur} onChange={setValeur} desactive={occupe} />

        {erreur && (
          <div className="message erreur" role="alert">
            {erreur}
          </div>
        )}

        <button type="button" className="bouton secondaire" onClick={onOubli}>
          Code oublié ? Me reconnecter
        </button>
      </div>
    </div>
  );
}
