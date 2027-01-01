// Règles du format PlanInfo partagées par les différentes commandes.

const path = require('path');

const SEMAINE_MAX = 53; // années de 53 semaines ISO, comme 2026

// S20_Dom_Alberti.pla, S1_19_Int_Gros.pla, S21_52_Int_Gross.pla (section 5.1)
const NOM_FICHIER = /^S(\d{1,2})(?:_(\d{1,2}))?_(Dom|Int)_(.+)\.pla$/;

// Renvoie { debut, fin, type, nom } si le nom du fichier est conforme et ses
// semaines comprises entre 1 et 53, sinon { erreur }.
function lireNomFichier(nomFichier) {
    const m = path.basename(nomFichier).match(NOM_FICHIER);
    if (!m) {
        return { erreur: 'nom de fichier non conforme (attendu S<n>_Dom_<Nom>.pla, S<a>_<b>_Int_<Nom>.pla...)' };
    }
    const debut = Number(m[1]);
    const fin = m[2] ? Number(m[2]) : debut;
    if (debut < 1 || fin > SEMAINE_MAX || debut > fin) {
        return { erreur: `plage de semaines invalide (${debut} a ${fin})` };
    }
    return { debut, fin, type: m[3], nom: m[4] };
}

module.exports = {
    SEMAINE_MAX,
    lireNomFichier
};
