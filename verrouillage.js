// Verrouillage de l'espace par code (4 ou 5 chiffres).
// Le code n'est JAMAIS enregistré en clair : seule une empreinte est conservée,
// sur ce téléphone uniquement, séparément pour chaque compte.

const PREFIXE = "verrou:";
export const ESSAIS_MAX = 5;

function lire(id) {
  try {
    const v = localStorage.getItem(PREFIXE + id);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

function ecrire(id, objet) {
  try {
    localStorage.setItem(PREFIXE + id, JSON.stringify(objet));
  } catch {}
}

function enBase64(octets) {
  return btoa(String.fromCharCode(...new Uint8Array(octets)));
}

function deBase64(texte) {
  return Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));
}

async function deriver(code, sel) {
  const cle = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: 150000 },
    cle,
    256
  );
  return enBase64(bits);
}

export function codeActif(id) {
  return !!(id && lire(id)?.hash);
}

export function longueurCode(id) {
  return lire(id)?.longueur || 4;
}

// Délai avant verrouillage, en secondes (0 = dès que l'on quitte l'application)
export function delaiVerrou(id) {
  const d = lire(id)?.delai;
  return typeof d === "number" ? d : 0;
}

export function definirDelai(id, delai) {
  const v = lire(id);
  if (v) ecrire(id, { ...v, delai });
}

export async function definirCode(id, code) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriver(code, sel);
  const ancien = lire(id);
  ecrire(id, {
    hash,
    sel: enBase64(sel),
    longueur: code.length,
    delai: ancien?.delai ?? 0,
    echecs: 0,
  });
}

export function retirerCode(id) {
  try {
    localStorage.removeItem(PREFIXE + id);
  } catch {}
}

// Retourne { ok } ou { ok:false, restants, bloque }
export async function verifierCode(id, code) {
  const v = lire(id);
  if (!v) return { ok: true };
  const hash = await deriver(code, deBase64(v.sel));
  if (hash === v.hash) {
    ecrire(id, { ...v, echecs: 0 });
    return { ok: true };
  }
  const echecs = (v.echecs || 0) + 1;
  ecrire(id, { ...v, echecs });
  return {
    ok: false,
    restants: Math.max(0, ESSAIS_MAX - echecs),
    bloque: echecs >= ESSAIS_MAX,
  };
}

// ---------- État en mémoire ----------
// Perdu dès que l'application est rechargée ou fermée : elle redemande alors le code.
let deverrouille = false;
let quitteLe = null;

export const estDeverrouille = () => deverrouille;
export const deverrouillerSession = () => {
  deverrouille = true;
  quitteLe = null;
};
export const verrouillerSession = () => {
  deverrouille = false;
};

// Appelé quand la page n'est plus visible (changement d'application, écran éteint…)
export function noterSortie() {
  if (deverrouille && quitteLe === null) quitteLe = Date.now();
}

// Appelé au retour : faut-il verrouiller ?
export function retourDoitVerrouiller(delaiSecondes) {
  if (!deverrouille || quitteLe === null) return false;
  const ecoule = Date.now() - quitteLe;
  quitteLe = null;
  return ecoule >= delaiSecondes * 1000;
}
