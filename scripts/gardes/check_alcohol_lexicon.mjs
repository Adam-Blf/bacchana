#!/usr/bin/env node
/**
 * Garde mécanique du lexique alcool - le validateur du dépôt de contenu
 * (`bacchana-content`) bloque tout terme d'alcool dans les packs JSON, mais il ne
 * couvre pas ce dépôt : `src/**\/*.ts(x)` (moteurs de jeu, écrans, contenu embarqué en
 * dur comme `src/content/*.ts`) est du CODE et échappe à cette garde-là. Ce script
 * échoue (exit 1) si un terme du lexique apparaît dans ces fichiers.
 *
 * Contexte : bug réel corrigé le 2026-08-05 - `src/core/engine/modeRegistry.ts`
 * prescrivait "tu bois", "trinque" (mode "Quitte ou Trinque") dans des chaînes
 * affichées à l'écran. Guideline App Store 1.4.3 : rejet quasi certain pour toute
 * app qui encourage la consommation d'alcool. Ce script transforme "on l'a nettoyé
 * une fois" en garde permanente.
 *
 * Portée volontairement limitée à `src/**\/*.ts(x)`, hors `*.test.ts(x)` (fixtures de
 * test non expédiées en production), plus `src/content/packs/*.json`. Ces paquets
 * étaient exclus au motif que le dépôt de contenu les garde déjà ; sauf que les
 * cartes ont été réécrites ICI, sans y repasser, et `qn-012` a servi le mot
 * « alcool » en production jusqu'au 2026-12-22. Dans une carte, contrairement à un
 * écran légal, « alcool » n'a aucun usage légitime : il y est interdit aussi.
 *
 * "alcool" seul n'est PAS dans le lexique : les écrans légaux et l'onboarding
 * affirment légitimement "sans alcool" / "n'encourage pas l'alcool" - c'est le
 * positionnement recherché, pas une violation.
 *
 * `gorgees` (sans accent) et `SHOT`/`shots`/`sips` restent des identifiants
 * techniques internes (PenaltyUnit, schéma de pack) jamais affichés tels quels à
 * l'écran (voir `calculatePenalty` dans `src/core/borderland.ts` : le texte réellement
 * affiché est toujours "N pénalité(s)" ou "PÉNALITÉ MAJEURE"). Le lexique ci-dessous
 * cible donc la prose accentuée ("gorgée"/"gorgées"), jamais l'enum technique.
 *
 * Usage : node scripts/gardes/check_alcohol_lexicon.mjs
 * Branché dans `npm test` (voir package.json) et la CI (.github/workflows/ci.yml).
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SRC_DIR = join(__dirname, '..', '..', 'src')

// ============================================================
// 1. Lexique - mots/expressions qui n'ont aucune raison légitime d'apparaître dans
//    une chaîne de code, sauf pour prescrire ou décrire la consommation d'alcool.
//    Chaque entrée est un couple [étiquette, RegExp] - la RegExp porte ses propres
//    \b pour éviter les faux positifs sur des mots plus longs (ex. "livrer" contient
//    "ivre", "boisson" contient "bois", "verrouille" ne contient PAS "verre").
// ============================================================

/**
 * Rend les frontières de mot conscientes d'Unicode.
 *
 * `\b` en JavaScript est ASCII. Dans « loi Évin », le « É » n'est pas un
 * caractère de mot pour le moteur, donc une frontière est reconnue juste avant
 * « vin », et `/\bvins?\b/` signale une loi de santé publique comme une
 * boisson. Constaté deux fois : le 2026-08-07 sur un commentaire citant
 * l'article L3323-2, puis le 2026-09-13 en portant la porte d'âge, dont le
 * raisonnement REPOSE sur cette loi - la garde interdisait d'écrire la raison
 * d'être du garde-fou qu'elle protège.
 *
 * Le piège n'a rien de particulier à « Évin » : tout mot accentué se terminant
 * ou commençant par un terme du lexique déclenche le même faux positif. Et un
 * faux positif sur une garde est plus grave qu'il n'y paraît : il pousse à la
 * contourner, donc à la désarmer.
 *
 * Le lexique reste écrit avec `\b`, qui est lisible ; c'est ici qu'on le
 * traduit en assertions Unicode.
 */
function frontieresUnicode(motif) {
  const source = motif.source
    // `\b` suivi d'un caractère de motif = frontière de DÉBUT de mot.
    .replace(/\\b(?=[\w[(])/g, '(?<![\\p{L}\\p{N}_])')
    // `\b` restant (fin de source) = frontière de FIN de mot.
    .replace(/\\b(?![\w[(])/g, '(?![\\p{L}\\p{N}_])')
  const flags = motif.flags.includes('u') ? motif.flags : `${motif.flags}u`
  return new RegExp(source, flags)
}

const LEXICON = [
  ['trinquer/trinque(nt)', /\btrinqu\w*/i],
  ['boire/bois/boit/boivent', /\bboi(s|t|re|vent)\b/i],
  ['gorgée(s) (prose accentuée, distincte de l\'enum technique "gorgees")', /gorgées?\b/i],
  ['cul sec', /cul[- ]sec/i],
  ['verre (contenant à boire)', /\bverres?\b/i],
  // (?<!-) exclut le jargon dev anglais légitime ("one-shot" = exécution unique,
  // rencontré dans les commentaires de migration) sans rouvrir la porte au terme
  // alcool : "shot" reste banni partout ailleurs, espace compris ("un shot").
  ['shot (prose, minuscule - distinct de l\'enum technique "SHOT")', /(?<!-)\bshot\b/],
  ['cuite (ivresse)', /\bcuites?\b/i],
  ['"la maison ne fait pas crédit"', /fait pas crédit/i],
  ['apéro', /\bap[ée]ro\b/i],
  ['ivre', /\bivres?\b/i],
  ['soûl/saoul', /\bso[uû]l(e|s|es)?\b/i],
  ['biture', /\bbitures?\b/i],
  ['beuverie', /\bbeuveries?\b/i],
  ['whisky', /\bwhisky\b/i],
  ['vodka', /\bvodkas?\b/i],
  ['rhum', /\brhums?\b/i],
  ['bière', /\bbi[eè]res?\b/i],
  ['cocktail (boisson)', /\bcocktails?\b/i],
  ['tequila', /\btequilas?\b/i],
  ['champagne', /\bchampagnes?\b/i],
  ['vin (boisson)', /\bvins?\b/i],
].map(([label, motif]) => [label, frontieresUnicode(motif)])

// ============================================================
// 2. Portée : src/**\/*.ts(x), hors *.test.ts(x). Le contenu JSON synchronisé
//    (src/content/packs/**) est déjà hors périmètre (extension .json, pas .ts(x)).
// ============================================================

function collectSourceFiles(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stats = statSync(full)
    if (stats.isDirectory()) {
      files.push(...collectSourceFiles(full))
      continue
    }
    if (!/\.(ts|tsx)$/.test(entry)) continue
    if (/\.test\.(ts|tsx)$/.test(entry)) continue
    files.push(full)
  }
  return files
}

const files = collectSourceFiles(SRC_DIR)

const PACKS_DIR = join(SRC_DIR, 'content', 'packs')
const packs = readdirSync(PACKS_DIR).filter((f) => f.endsWith('.json')).map((f) => join(PACKS_DIR, f))
if (packs.length === 0) {
  console.error('Lexique alcool : aucun paquet de cartes lu - la garde ne mesurerait rien.')
  process.exit(1)
}
const LEXICON_CARTES = [...LEXICON, ['alcool (dans une carte)', frontieresUnicode(/\balcool\w*/i)]]

// ============================================================
// 3. Évaluation
// ============================================================

const findings = []

for (const file of [...files, ...packs]) {
  const content = readFileSync(file, 'utf-8')
  const lines = content.split('\n')
  for (const [label, pattern] of file.endsWith('.json') ? LEXICON_CARTES : LEXICON) {
    lines.forEach((line, i) => {
      if (pattern.test(line)) {
        findings.push({ file: relative(join(__dirname, '..', '..'), file), line: i + 1, label, text: line.trim() })
      }
    })
  }
}

console.log('\nGarde du lexique alcool (scripts/gardes/check_alcohol_lexicon.mjs)\n')
console.log(`${files.length} fichier(s) source scannés (src/**/*.ts(x), hors *.test.ts(x)) et ${packs.length} paquets de cartes.\n`)

if (findings.length > 0) {
  console.error(`${findings.length} occurrence(s) interdite(s) détectée(s) :\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}  [${f.label}]`)
    console.error(`    ${f.text}`)
  }
  console.error(
    '\nTerme du lexique alcool trouvé dans du code (chaîne potentiellement visible à l\'écran).' +
      '\nApple guideline 1.4.3 : reformuler en pénalité abstraite avant de committer.\n'
  )
  process.exit(1)
}

console.log('Aucun terme du lexique alcool détecté dans le code source.')
