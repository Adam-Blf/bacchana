import * as z from 'zod/mini'
import type { ComponentType } from 'react'
import type { IconName } from '@/components/ui/icon-names'

// ============================================
// GAME MODES
// ============================================

/** Every mode the multi-mode engine knows about. Mirrors bacchana-content schema `pack.mode`. */
export type GameMode =
  | 'borderland'
  | 'quiz'
  | 'ranking'
  | 'auction'
  | 'picolo'
  | 'truthOrDare'
  | 'neverHaveIEver'
  | 'whoAmong'
  | 'wouldYouRather'
  | 'itsA10But'
  | 'sevenSeconds'
  | 'tribunal'
  | 'roulette'
  | 'fauxFrere'
  | 'barometre'

export const GAME_MODES: GameMode[] = [
  'borderland',
  'quiz',
  'ranking',
  'auction',
  'picolo',
  'truthOrDare',
  'neverHaveIEver',
  'whoAmong',
  'wouldYouRather',
  'itsA10But',
  'sevenSeconds',
  'tribunal',
  'roulette',
  'fauxFrere',
  'barometre',
]

/** Modes driven by the generic prompt session (pack-based, tour par tour). */
export type PromptMode = Exclude<
  GameMode,
  'borderland' | 'tribunal' | 'roulette' | 'quiz' | 'ranking' | 'auction' | 'barometre'
>

export const PROMPT_MODES: PromptMode[] = [
  'picolo',
  'truthOrDare',
  'neverHaveIEver',
  'whoAmong',
  'wouldYouRather',
  'itsA10But',
  'sevenSeconds',
]

// ============================================
// CONTENT PACK SCHEMA (aligned on bacchana-content/schema/content.schema.json)
// ============================================

export const PenaltySchema = z.strictObject({
  sips: z.optional(z.int().check(z.minimum(1))),
  shots: z.optional(z.int().check(z.minimum(1))),
})

export const RuleTypeSchema = z.enum(['instant', 'persistent', 'role'])

export const RuleSchema = z.strictObject({
  type: RuleTypeSchema,
  durationTurns: z.optional(z.int().check(z.minimum(1))),
})

export const TargetsSchema = z.enum([
  'self',
  'chosen',
  'all',
  'gender-m',
  'gender-f',
  'pair',
  'single',
  'couple',
])

export const PackItemSchema = z.strictObject({
  id: z.string().check(z.regex(/^[a-z0-9-]+$/)),
  text: z.string().check(z.minLength(1)),
  textAlt: z.optional(z.string().check(z.minLength(1))),
  penalty: z.optional(PenaltySchema),
  rule: z.optional(RuleSchema),
  targets: z.optional(TargetsSchema),
  tags: z.optional(z.array(z.string())),
  minPlayers: z.optional(z.int().check(z.minimum(2))),
})

export const IntensitySchema = z.enum(['soft', 'medium', 'hot', 'chaos'])

/**
 * Schema de validation des modes.
 *
 * DERIVE de `GAME_MODES`, jamais recopie. Cette liste etait ecrite a la main
 * juste au-dessus de celle qu'elle est censee valider : ajouter un mode au
 * type le laissait invalide au schema, et la seule chose qui l'a signale est
 * le compilateur, deux fichiers plus loin. Une liste recopiee a cote de sa
 * source diverge au premier ajout - c'est arrive le 2026-08-30 en ajoutant
 * Le Faux Frere.
 *
 * `as [GameMode, ...GameMode[]]` est exige par zod, qui veut un tuple non
 * vide : `GAME_MODES` en est un, TypeScript ne peut simplement pas le prouver
 * depuis un tableau.
 */
export const GameModeSchema = z.enum(GAME_MODES as [GameMode, ...GameMode[]])

export const PackMetaSchema = z.strictObject({
  id: z.string().check(z.regex(/^[a-z0-9-]+$/)),
  mode: GameModeSchema,
  lang: z.enum(['fr']),
  title: z.string().check(z.minLength(1)),
  subtitle: z.optional(z.string()),
  premium: z.boolean(),
  minPlayers: z.optional(z.int().check(z.minimum(2))),
  intensity: z.optional(IntensitySchema),
})

export const ContentPackSchema = z.strictObject({
  schemaVersion: z.literal(1),
  pack: PackMetaSchema,
  items: z.array(PackItemSchema).check(z.minLength(1)),
})

export type Targets = z.infer<typeof TargetsSchema>
export type PackItem = z.infer<typeof PackItemSchema>
export type Intensity = z.infer<typeof IntensitySchema>
export type ContentPack = z.infer<typeof ContentPackSchema>

/** Validates a raw JSON value against the content pack schema. Throws a readable error on mismatch. */
export function parseContentPack(raw: unknown): ContentPack {
  return ContentPackSchema.parse(raw)
}

/** Metadata entry for a premium pack, shown as a locked tile before purchase. */
export interface PremiumCatalogEntry {
  id: string
  mode: GameMode
  title: string
  subtitle: string
  intensity: Intensity
  premium: true
  itemCount: number
}

// ============================================
// MODE DEFINITION (registry entry)
// ============================================

/** Règles courtes affichées par ModeRulesScreen, ton comptoir de taverne. */
export interface ModeRules {
  /** Titre affiché en tête de l'écran de règles. */
  title: string
  /** 3 à 5 étapes courtes, dans l'ordre de jeu. */
  steps: string[]
}

/** Durée ressentie d'une manche. Voir `ModeDefinition.dureeIndicative`. */
export type DureeIndicative = 'court' | 'moyen' | 'long'

export interface ModeDefinition {
  id: GameMode
  title: string
  subtitle: string
  /**
   * Nom d'icone du jeu partage (`IconName`), rendu tel quel par `<Icon>`.
   *
   * Ce champ portait un nom de composant d'un ancien jeu (`Spade`, `Disc3`) que le hub
   * transformait en chemin de PNG. C'etait le troisieme systeme d'icones de
   * l'app, et une faute de frappe ne se voyait qu'a l'ecran. Le type le refuse
   * desormais a la compilation.
   */
  icon: IconName
  /** Classe d'aplat de la tuile du hub, par FAMILLE de jeu et non par position.
   *  Attribuee par index, la couleur se decalait des qu'un mode devenait
   *  disponible ou indisponible selon le nombre de joueurs, et n'apprenait rien
   *  au joueur. Ici le bleu interroge, le rose expose, le jaune presse, le lime
   *  arbitre. Voir MODE_REGISTRY et le test qui verrouille la totalite. */
  tileColor: string
  minPlayers: number
  /**
   * Durée ressentie d'une manche, pour le rythme de « Lance la soirée ».
   *
   * Trois valeurs et pas des minutes : personne ne sait honnêtement dire qu'un
   * mode dure onze minutes, et une fausse précision se propagerait dans toute la
   * logique de séquençage. Trois paliers se décident à l'oeil par quelqu'un qui
   * a fait tourner le mode en soirée.
   */
  dureeIndicative: DureeIndicative
  /**
   * Vrai quand le mode exige d'expliquer ses règles avant de commencer.
   *
   * Volontairement explicite, et non déduit du nombre d'étapes de `rules`. Un
   * mode peut avoir cinq étapes courtes et se comprendre en dix secondes ; une
   * donnée dérivée d'une autre finit toujours par mentir.
   */
  demandeExplication: boolean
  /**
   * Duree de la manche pour un mode CHRONOMETRE, en secondes. Absent quand le
   * mode ne se joue pas contre la montre.
   *
   * « 7 Secondes » promettait sept secondes dans son titre, dans son
   * sous-titre et dans ses regles, et l'ecran n'en comptait aucune : le mode
   * passe par l'ecran generique des cartes a prompt, qui ne connait pas le
   * temps. Le registre porte donc la duree, et l'ecran affiche un chrono des
   * qu'elle existe - un nouveau mode chronometre se contente de la declarer.
   */
  chronoSecondes?: number
  /** Lazy-loaded screen component for this mode. */
  component: () => Promise<{ default: ComponentType }>
  /** Ids of free packs bundled for this mode (empty for borderland/tribunal/roulette). */
  freePackIds: string[]
  /** Whether this mode has premium packs available (locked until entitlement). */
  hasPremiumPacks: boolean
  /** Règles courtes du mode, affichées via ModeRulesScreen depuis le hub et l'écran de jeu. */
  rules: ModeRules
}
