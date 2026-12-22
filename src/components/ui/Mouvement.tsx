import type { ReactNode } from 'react'
import { AnimatePresence, motion, type HTMLMotionProps } from 'framer-motion'

/**
 * Les trois gestes communs à tous les jeux.
 *
 * Ils vivent ici pour qu'un chiffre qui monte, un verdict qui tombe et une liste
 * qui s'installe aient le MÊME mouvement partout. Trois règles tenues par ce
 * fichier, chacune payée une fois :
 *   - aucune boucle infinie (`check_boucles`) : chaque geste joue une fois ;
 *   - seulement `transform` et `opacity` : rien qui recalcule la mise en page ;
 *   - rien à faire pour le mouvement réduit, `MotionConfig` (App.tsx) retire les
 *     déplacements et les échelles et ne garde que le fondu.
 */

/**
 * Un nombre qui change : l'ancien sort par le haut, le nouveau entre par le bas.
 *
 * Le nombre juste est dans le DOM dès le premier rendu, jamais une valeur
 * intermédiaire : un compteur qui défile annoncerait de faux scores aux lecteurs
 * d'écran, et à la table qui lit par-dessus l'épaule.
 */
export function Chiffre({ valeur, className }: { valeur: number; className?: string }) {
  return (
    <span className="relative inline-block tabular-nums">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={valeur}
          initial={{ y: '60%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '-60%', opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={className ?? 'inline-block'}
        >
          {valeur}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Un verdict : il s'abat comme un coup de tampon, puis ne bouge plus. */
export function Tampon({ children, ...props }: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 1.5, rotate: -5 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      {...props}
    >
      {children}
    </motion.div>
  )
}

/** Au-delà, une ligne n'attend plus : la quinzième ne doit pas arriver en retard. */
const LIGNES_DECALEES = 8

/** Une ligne d'une liste qui s'installe, `rang` partant de zéro. */
export function Ligne({
  rang,
  comme = 'div',
  className,
  children,
}: {
  rang: number
  comme?: 'div' | 'li' | 'section'
  className?: string
  children: ReactNode
}) {
  const Balise = motion[comme]
  return (
    <Balise
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(rang, LIGNES_DECALEES) * 0.03 }}
      className={className}
    >
      {children}
    </Balise>
  )
}
