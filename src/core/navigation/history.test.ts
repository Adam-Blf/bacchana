import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  bindNavigation,
  navPush,
  navReplace,
  navBack,
  navHome,
  peutRemonter,
  pushOverlay,
  closeOverlay,
  setBackGuard,
  __resetNavigationForTests,
} from './history'
import type { AppScreen } from '@/types'

// jsdom queues history traversal as a task; a 0 ms tick can race it.
// 25 ms was still losing that race on a loaded machine (two failures observed
// on 2026-08-02, both on assertions right after a traversal), so the margin is
// widened. The suite stays under 3 s.
const tick = () => new Promise((r) => setTimeout(r, 100))

describe('navigation history layer', () => {
  let screen: AppScreen
  let applied: AppScreen[]
  let sens: string[]
  // Faux par defaut : les tests simulent une partie en cours, donc la trappe de
  // sortie ramene sur l'ecran racine au lieu de fermer l'application - jsdom
  // n'a pas d'entree d'historique anterieure ou retomber.
  let peutQuitter: boolean

  beforeEach(() => {
    __resetNavigationForTests()
    screen = 'hub'
    applied = []
    sens = []
    peutQuitter = false
    bindNavigation({
      applyScreen: (s, retour) => {
        screen = s
        applied.push(s)
        sens.push(retour ? 'retour' : 'avance')
      },
      getScreen: () => screen,
      peutQuitter: () => peutQuitter,
    })
  })

  afterEach(() => {
    __resetNavigationForTests()
    vi.useRealTimers()
  })

  it('pushes screens and applies them', () => {
    navPush('rules')
    expect(screen).toBe('rules')
  })

  // La transition d'ecran part dans l'autre sens quand on revient.
  it('signale un retour, et seulement un retour', async () => {
    navPush('rules')
    window.history.back()
    await tick()
    navPush('settings')
    navHome()
    await tick()
    expect(sens).toEqual(['avance', 'retour', 'avance', 'retour'])
  })

  it('does not stack duplicate consecutive screens', () => {
    navPush('rules')
    navPush('rules')
    expect(applied).toEqual(['rules'])
  })

  it('hardware back returns to the previous screen', async () => {
    navPush('rules')
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  it('replace does not add a history entry', async () => {
    navPush('game')
    navReplace('welcome')
    expect(screen).toBe('welcome')
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  it('navBack goes one step back like the hardware button', async () => {
    navPush('rules')
    navBack()
    await tick()
    expect(screen).toBe('hub')
  })

  it('back closes an open overlay before leaving the screen', async () => {
    navPush('game')
    const onClose = vi.fn()
    pushOverlay('modal-a', onClose)
    window.history.back()
    await tick()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen).toBe('game')
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  it('UI-initiated overlay close pops its entry without re-firing onClose', async () => {
    navPush('game')
    const onClose = vi.fn()
    pushOverlay('modal-a', onClose)
    closeOverlay('modal-a')
    await tick()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen).toBe('game')
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  it('navHome unwinds screens and overlays back to the root', async () => {
    navPush('game')
    const onClose = vi.fn()
    pushOverlay('modal-a', onClose)
    navHome()
    await tick()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen).toBe('hub')
  })

  it('a back guard can consume the gesture', async () => {
    navPush('game')
    const guard = vi.fn(() => true)
    setBackGuard(guard)
    window.history.back()
    await tick()
    expect(guard).toHaveBeenCalledTimes(1)
    expect(screen).toBe('game')
    setBackGuard(null)
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  it('navHome bypasses the back guard', async () => {
    navPush('game')
    setBackGuard(() => true)
    navHome()
    await tick()
    expect(screen).toBe('hub')
  })

  /**
   * Deux `navHome` rapproches ne doivent DEROULER QU'UNE FOIS.
   *
   * `history.go` est asynchrone : la position ne bouge qu'a l'arrivee du
   * `popstate`. Deux appels avant cette arrivee lisent donc la meme profondeur
   * et reculent deux fois la meme distance, ce qui depasse la racine et sort de
   * l'application.
   *
   * Ce n'est pas un cas de laboratoire : quitter un jeu a cartes appelle
   * `goToHub` explicitement, puis vide la session, ce qui reveille la garde
   * « aucune session en cours » qui appelle `goToHub` a son tour. Mesure cinq
   * fois de suite sur Le Taulier le 2026-09-01, avec pour symptome une page
   * vide - on avait quitte le site.
   */
  it('ne deroule qu une fois quand navHome est appele deux fois de suite', async () => {
    navPush('game')
    navPush('settings')

    // On observe le GESTE, pas son resultat. jsdom borne le deplacement a
    // l'index zero : le depassement n'y produit aucun symptome, et une
    // assertion sur l'ecran obtenu passe au vert AVEC ET SANS le correctif -
    // verifie, elle ne prouvait rien. Le contrat qu'on defend est « une seule
    // traversee est emise », et c'est exactement ce que compte cet espion.
    const go = vi.spyOn(window.history, 'go')
    navHome()
    navHome()
    expect(go).toHaveBeenCalledTimes(1)
    go.mockRestore()

    await tick()
    expect(screen).toBe('hub')
  })

  it('backing past the root with a game running restores the root, silently', async () => {
    window.history.back()
    await tick()
    expect(screen).toBe('hub')
    // L'entree racine a ete reposee : la navigation repart normalement.
    navPush('rules')
    expect(screen).toBe('rules')
  })

  // Vue rouge avant le correctif du 2026-08-31 : `top()` rendait l'entree
  // d'overlay morte, la condition `kind === 'screen'` echouait, et AUCUN ecran
  // n'etait applique - l'affichage restait sur `mode-rules` alors que
  // l'historique etait revenu sur le jeu. C'est cette derive qui finissait par
  // faire surgir la notification de sortie au milieu d'une partie.
  it('back applies the last real screen even when a stale overlay sits above it', async () => {
    navPush('game')
    pushOverlay('picker', () => {})
    navPush('mode-rules')

    window.history.back()
    await tick()

    expect(screen).toBe('game')
  })

  it('an overlay closed from the UI never strands the screen underneath', async () => {
    navPush('game')
    pushOverlay('picker', () => {})
    closeOverlay('picker')
    await tick()
    expect(screen).toBe('game')

    window.history.back()
    await tick()
    expect(screen).toBe('hub')
  })

  /**
   * LE DEFAUT LE PLUS COUTEUX DE LA CAMPAGNE DU 2026-09-14, et il tenait en une
   * ligne d'ecran.
   *
   * L'accueil choisissait entre « revenir au hub » et « avancer vers le hub »
   * en regardant s'il existait deja une tablee : `hasPlayers()`. Le
   * raisonnement se tenait - on n'arrive sur l'accueil avec des joueurs que
   * depuis le hub, par « Modifier ». Sauf que LES JOUEURS SONT PERSISTES.
   *
   * A la deuxieme ouverture de l'application, la tablee de la veille etait donc
   * encore la, l'accueil etait la RACINE de l'historique, et « Pousser la
   * porte » appelait `goBack()`. Le retour tombait sur la trappe de sortie,
   * rien ne tournait donc `peutQuitter()` rendait vrai, et L'APPLICATION SE
   * FERMAIT. Mesure en navigateur : deuxieme ouverture, un appui, `about:blank`.
   *
   * Le bouton le plus important du produit, pour tout utilisateur qui revient.
   */
  describe('peutRemonter - y a-t-il un ecran dessous', () => {
    it('est faux sur l ecran racine : un retour y tomberait dans la trappe', () => {
      expect(peutRemonter()).toBe(false)
    })

    it('devient vrai des qu un ecran est empile', () => {
      navPush('settings')
      expect(peutRemonter()).toBe(true)
    })

    it('redevient faux une fois revenu a la racine', async () => {
      navPush('settings')
      expect(peutRemonter()).toBe(true)
      navBack()
      await tick()
      expect(peutRemonter()).toBe(false)
    })

    it('reste faux apres un simple remplacement : remplacer n empile rien', () => {
      navReplace('welcome')
      expect(peutRemonter()).toBe(false)
    })

    it('compte aussi les surcouches, qui portent leur propre entree', () => {
      pushOverlay('paywall', () => {})
      expect(peutRemonter()).toBe(true)
    })
  })
})
