import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Chiffre } from './Mouvement'

describe('Chiffre', () => {
  afterEach(cleanup)

  // Un compteur qui defile annoncerait de faux scores : la bonne valeur doit etre
  // la des le rendu, sans attendre la fin du mouvement.
  it('porte la nouvelle valeur immediatement, sans valeur intermediaire', () => {
    const { rerender } = render(<Chiffre valeur={2} />)
    expect(screen.getByText('2')).toBeInTheDocument()

    rerender(<Chiffre valeur={7} />)
    expect(screen.getByText('7')).toBeInTheDocument()
    for (const faux of ['3', '4', '5', '6']) expect(screen.queryByText(faux)).toBeNull()
  })
})
