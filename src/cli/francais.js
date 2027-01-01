// Interface en français. La bibliothèque Caporal n'est pas traduisible : l'aide
// est donc produite ici, à partir de la définition des commandes, et ses
// messages d'erreur sont traduits.

const { stripVTControlCharacters } = require('util');
require('colors');

const OPTIONS_GLOBALES = [
    ['-h, --help', "Afficher l'aide generale ou celle d'une commande."],
    ['-V, --version', 'Afficher la version.'],
    ['--no-color', 'Desactiver les couleurs.'],
    ['-v, --verbose', 'Mode bavard : afficher aussi les messages de debogage.'],
    ['--quiet', "Mode discret : n'afficher que les avertissements et les erreurs de la bibliotheque."],
    ['--silent', 'Mode silencieux : couper les messages de la bibliotheque.']
];

const LARGEUR = 80;

// Coupe un texte en lignes d'au plus "largeur" caractères, entre deux mots.
function couper(texte, largeur) {
    const lignes = [''];
    for (const mot of String(texte).split(' ')) {
        const derniere = lignes[lignes.length - 1];
        if (derniere && derniere.length + mot.length + 1 > largeur) lignes.push(mot);
        else lignes[lignes.length - 1] = derniere ? `${derniere} ${mot}` : mot;
    }
    return lignes;
}

// Tableau à deux colonnes : [[nom, description], ...].
function tableau(lignes) {
    const marge = Math.max(...lignes.map(([nom]) => nom.length)) + 2;
    return lignes.flatMap(([nom, description]) => couper(description, LARGEUR - marge - 4)
        .map((texte, i) => `    ${(i === 0 ? nom : '').padEnd(marge)}${texte}`))
        .join('\n');
}

function detailOption(option) {
    let texte = option.description;
    if (option.required) texte += ' (obligatoire)';
    if (option.default !== undefined && option.default !== false) texte += ` (par defaut : ${option.default})`;
    return texte;
}

// Aide d'une commande, ou aide générale si "commande" est absente.
function aide(programme, commande) {
    const bin = programme.getBin();
    const sections = [`${programme.getName()} ${programme.getVersion()}`];

    if (commande) {
        sections.push(`${'UTILISATION'.bold} — ${commande.name}\n    ${commande.synopsis}`);
        sections.push(commande.description);
        if (commande.args.length) {
            sections.push(`${'ARGUMENTS'.bold}\n${tableau(commande.args.map((a) => [a.synopsis, a.description]))}`);
        }
        const options = commande.options.filter((o) => o.visible);
        if (options.length) {
            sections.push(`${'OPTIONS'.bold}\n${tableau(options.map((o) => [o.synopsis, detailOption(o)]))}`);
        }
    } else {
        sections.push(`${'UTILISATION'.bold}\n    ${bin} <commande> [ARGUMENTS...] [OPTIONS...]`);
        const commandes = programme.getCommands().filter((c) => c.visible);
        sections.push(`${'COMMANDES'.bold} — Tapez "${bin} help <commande>" pour l'aide d'une commande\n`
            + tableau(commandes.map((c) => [c.name, c.description])));
    }

    sections.push(`${'OPTIONS GLOBALES'.bold}\n${tableau(OPTIONS_GLOBALES)}`);
    return `\n${sections.join('\n\n')}\n`;
}

// Renvoie le texte d'aide demandé par "--help", "-h" ou "help [commande]",
// ou null si la ligne de commande ne demande pas d'aide.
function aideDemandee(programme, argv) {
    const mots = argv.filter((a) => !a.startsWith('-'));
    const parOption = argv.includes('--help') || argv.includes('-h');
    if (!parOption && mots[0] !== 'help') return null;

    if (mots[0] === 'help') mots.shift();
    const commande = programme.getCommands().find((c) => c.visible
        && mots.some((mot) => mot === c.name || c.getAliases().includes(mot)));
    return aide(programme, commande);
}

const TYPES = { number: 'un nombre', boolean: 'un booleen', string: 'un texte' };

const TRADUCTIONS = [
    [/^The following errors? occured:$/, () => 'la commande est incorrecte.'],
    [/^- Missing required argument (.+)\.$/, (m) => `- Argument obligatoire manquant : <${m[1]}>.`],
    [/^- Missing required flag (.+)\.$/, (m) => `- Option obligatoire manquante : ${m[1]}.`],
    [/^- Invalid value for (option|argument) (.+)\.$/,
        (m) => `- Valeur invalide pour ${m[1] === 'option' ? "l'option" : "l'argument"} ${m[2]}.`],
    [/^\s*Expected a (number|boolean|string),? but got "(.*)"\.$/,
        (m) => `  Valeur attendue : ${TYPES[m[1]]}. Valeur recue : "${m[2]}".`],
    [/^- Too many argument\(s\) for command (\S+)\. Got (\d+), expected (?:exactly (\d+)|between (\d+) and (\d+))\.$/,
        (m) => `- Trop d'arguments pour la commande ${m[1]} : ${m[2]} recus, `
            + `${m[3] !== undefined ? m[3] : `de ${m[4]} a ${m[5]}`} attendu(s).`],
    [/^- Unknown option (\S+?)\.(?: Did you mean (.+?) ?\?)?\s*$/,
        (m) => `- Option inconnue : ${m[1]}.${m[2] ? ` Vouliez-vous dire ${m[2].replace(/ or maybe /g, ' ou ')} ?` : ''}`],
    [/^Synopsis: (.*)$/, (m) => `Syntaxe : ${m[1]}`]
];

function traduireErreur(programme, message) {
    const texte = stripVTControlCharacters(message);
    const suite = `Tapez "${programme.getBin()} --help" pour la liste des commandes.`;

    const inconnue = texte.match(/^Unknown command (\S+?)\.(?: Did you mean (.+?) ?\?)?$/);
    // Sans commande, Caporal prend la première option (--no-color) pour son nom.
    if (texte.startsWith('Unspecified command') || (inconnue && inconnue[1].startsWith('-'))) {
        return `aucune commande indiquee. ${suite}`;
    }
    if (inconnue) {
        const proposition = inconnue[2] ? ` Vouliez-vous dire ${inconnue[2].replace(/ or maybe /g, ' ou ')} ?` : '';
        return `commande inconnue : ${inconnue[1]}.${proposition} ${suite}`;
    }

    return texte.split('\n').map((ligne) => {
        for (const [motif, traduction] of TRADUCTIONS) {
            const m = ligne.match(motif);
            if (m) return traduction(m);
        }
        return ligne;
    }).join('\n');
}

module.exports = { aideDemandee, traduireErreur };
