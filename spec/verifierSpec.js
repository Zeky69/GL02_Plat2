const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RACINE = path.join(__dirname, '..');
const MODELE = fs.readFileSync(path.join(RACINE, 'data_SujetA/planningDom/S20_Dom_Alberti.pla'));

// Vérifie un fichier temporaire de nom et de contenu donnés.
function verifier(nom, contenu = MODELE) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adom-'));
    try {
        const fichier = path.join(tmp, nom);
        fs.writeFileSync(fichier, contenu);
        try {
            const sortie = execFileSync('node', ['adom.js', 'verifier', fichier, '--no-color'],
                { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
            return { code: 0, sortie };
        } catch (e) {
            return { code: e.status, sortie: e.stdout + e.stderr };
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

describe('verifier : nom de fichier et plage de semaines (ticket 2)', function () {
    const cas = {
        'S99_Dom_Alberti.pla': 'plage de semaines invalide (99 a 99)',
        'S0_Dom_Alberti.pla': 'plage de semaines invalide (0 a 0)',
        'S30_20_Dom_Alberti.pla': 'plage de semaines invalide (30 a 20)',
        'Foo_Dom_Alberti.pla': 'nom de fichier non conforme',
        'S20_Alberti.pla': 'Nom de fichier sans type de vue'
    };
    Object.entries(cas).forEach(([nom, message]) => {
        it(`refuse ${nom}`, function () {
            const r = verifier(nom);
            expect(r.sortie).toContain(message);
            expect(r.code).toBe(1);
        });
    });

    it('accepte la semaine 53', function () {
        expect(verifier('S53_Dom_Alberti.pla').code).toBe(0);
    });
});

// Remplace la première intervention du modèle par la cellule donnée.
function avecCellule(cellule) {
    return MODELE.toString('utf8').replace(/Infirmière \([^)]*\)/, cellule);
}

describe('verifier : cellules domicile (ticket 6)', function () {
    ['Infirmiere (123)', 'Infirmiere ()', 'Infirmiere (C.Gross)', 'Infirmiere  (C. Gross)'].forEach((cellule) => {
        it(`refuse "${cellule}"`, function () {
            const r = verifier('S20_Dom_Alberti.pla', avecCellule(cellule));
            expect(r.sortie).toContain(`Cellule Dom invalide : "${cellule}"`);
            expect(r.code).toBe(1);
        });
    });

    ['Infirmière (C. Gross)', 'Repas(Sodoxa)', 'Ambulance (Ambi2000)'].forEach((cellule) => {
        it(`accepte "${cellule}"`, function () {
            expect(verifier('S20_Dom_Alberti.pla', avecCellule(cellule)).code).toBe(0);
        });
    });
});

describe('verifier : encodage UTF-8 et BOM (ticket 7)', function () {
    const BOM = Buffer.from([0xEF, 0xBB, 0xBF]);

    it('accepte un fichier UTF-8 commençant par un BOM', function () {
        const r = verifier('S20_Dom_Alberti.pla', Buffer.concat([BOM, MODELE]));
        expect(r.code).toBe(0);
        expect(r.sortie).toContain('[OK]');
    });

    it("signale un octet invalide dans l'adresse de la ligne 1", function () {
        const contenu = Buffer.from(MODELE);
        contenu[contenu.indexOf('Pinel')] = 0xE9; // "é" en Latin-1
        const r = verifier('S20_Dom_Alberti.pla', contenu);
        expect(r.sortie).toContain('Ligne 1 : Encodage UTF-8 invalide (PLA-08)');
        expect(r.code).toBe(1);
    });
});
