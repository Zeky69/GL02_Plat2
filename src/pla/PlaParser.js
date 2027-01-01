// Analyseur du format .pla (SPEC_1).

const { PRESTATION } = require('./grammaire.js');

var PlaParser = function(type, sTokenize, sParsedSymb) {
    this.type = type;
    this.showTokenize = sTokenize;
    this.showParsedSymbols = sParsedSymb;
    this.errorCount = 0;
    this.lineNumber = 0;
    this.header = null;
    this.grid = [];
    this.errors = [];
    // Si true, les erreurs sont conservées dans this.errors sans être affichées.
    this.silent = false;
};

PlaParser.prototype.errMsg = function(msg) {
    this.errorCount++;
    const message = `Ligne ${this.lineNumber} : ${msg}`;
    this.errors.push(message);
    if (!this.silent) console.log(`[ERREUR] ${message}`);
};

PlaParser.prototype.tokenize = function(data) {
    var separator = /\r?\n/;
    return data.replace(/\r?\n$/, '').split(separator);
};

PlaParser.prototype.parse = function(data) {
    // Le BOM UTF-8 éventuel en tête de fichier est ignoré.
    var lines = this.tokenize(data.replace(/^\uFEFF/, ''));
    if (this.showTokenize) {
        console.log(lines);
    }
    // U+FFFD remplace les octets illisibles lors du décodage UTF-8.
    const illisible = lines.findIndex((line) => line.includes('\uFFFD'));
    if (illisible !== -1) {
        this.lineNumber = illisible + 1;
        return this.errMsg("Encodage UTF-8 invalide (PLA-08)");
    }
    this.enTete(lines);
    this.declarationJours(lines);
    this.grille(lines);
};

PlaParser.prototype.next = function(lines) {
    this.lineNumber++;
    const line = lines.shift();
    if (this.showParsedSymbols) console.log(`L${this.lineNumber}:`, line);
    return line;
};

PlaParser.prototype.enTete = function(lines) {
    const line = this.next(lines);
    if (!line) return this.errMsg("Fichier vide, en-tête manquant");

    if (this.type === 'Dom') {
        const match = line.match(/^### (M\.|Mme\.|Mme) (.+?) -- (.+)$/);
        if (!match) return this.errMsg("En-tête Dom invalide");
        this.header = { civilite: match[1], nom: match[2], adresse: match[3] };
    } else if (this.type === 'Int') {
        const match = line.match(/^### ([A-Za-zÀ-ÿ]\.) (.+?) -- (.+)$/);
        if (!match) return this.errMsg("En-tête Int invalide");
        this.header = { initiale: match[1], nom: match[2], metier: match[3] };
    } else {
        return this.errMsg("Type d'en-tête inconnu");
    }
};

PlaParser.prototype.declarationJours = function(lines) {
    const line = this.next(lines);
    const jours = "lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche";
    if (line !== jours) {
        this.errMsg(`Déclaration des jours invalide (attendu: "${jours}")`);
    }
};

PlaParser.prototype.grille = function(lines) {
    if (lines.length !== 48) {
        this.errMsg(`Nombre de créneaux incorrect : ${lines.length} lignes trouvées au lieu de 48`);
    }
    while (lines.length > 0) {
        this.ligneCreneau(lines);
    }
};

PlaParser.prototype.ligneCreneau = function(lines) {
    const line = this.next(lines);
    // Chaque cellule est suivie d'un ';' : le dernier est retiré avant le découpage.
    const finale = line.endsWith(';');
    const parts = (finale ? line.slice(0, -1) : line).split(';');
    if (parts.length > 7) {
        return this.errMsg(`valeur surnumeraire "${parts.slice(7).join(';')}" apres la 7e cellule`);
    }
    if (parts.length < 7) {
        return this.errMsg(`${parts.length} cellule(s) au lieu de 7`);
    }
    if (!finale) {
        return this.errMsg(`point-virgule manquant apres la 7e cellule`);
    }
    const cellules = parts.map((raw) => this.cellule(raw.trim()));
    this.grid.push(cellules);
};

PlaParser.prototype.cellule = function(val) {
    if (val === 'vide') return null;

    if (this.type === 'Dom') {
        // Même grammaire que la commande modifier.
        if (!PRESTATION.test(val)) {
            this.errMsg(`Cellule Dom invalide : "${val}"`);
            return null;
        }
        const [, service, prestataire] = val.match(/^(.+?) ?\((.+)\)$/);
        return { service, prestataire, texte: val };
    } else {
        if (val === 'Indisponible') return { indisponible: true, texte: val };
        const match = val.match(/^(M\.|Mme\.|Mme) (.+?) \((.+)\)$/);
        if (!match) {
            this.errMsg(`Cellule Int invalide : "${val}"`);
            return null;
        }
        return { beneficiaire: `${match[1]} ${match[2]}`, adresse: match[3], texte: val };
    }
};

module.exports = PlaParser;