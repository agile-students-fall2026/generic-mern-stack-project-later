import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import BottomNav from './BottomNav'

afterEach(cleanup)

function renderNav(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>,
  )
}

describe('Bottom nav', () => {
  it('has the five tabs, each going to the right page', () => {
    renderNav()
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/map',
      '/create',
      '/friends',
      '/profile',
    ])
    expect(links.map((link) => link.textContent)).toEqual(['Home', 'Map', 'Create', 'Friends', 'Profile'])
  })

  it('shows an icon on every tab and hides it from screen readers', () => {
    renderNav()
    const icons = document.querySelectorAll('nav svg')
    expect(icons).toHaveLength(5)
    icons.forEach((icon) => expect(icon.getAttribute('aria-hidden')).toBe('true'))
  })

  it('marks only the current tab, in the brand color', () => {
    renderNav('/friends')
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current).toHaveLength(1)
    expect(current[0].textContent).toBe('Friends')
    expect(current[0].className).toContain('text-brand')
    expect(screen.getByRole('link', { name: 'Map' }).className).not.toContain('text-brand')
  })

  it('keeps Home from lighting up on other pages', () => {
    renderNav('/map')
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('link', { name: 'Map' }).getAttribute('aria-current')).toBe('page')
  })

  it('keeps a tab active on the pages inside it', () => {
    renderNav('/friends/u_2')
    expect(screen.getByRole('link', { name: 'Friends' }).getAttribute('aria-current')).toBe('page')
  })

  it('makes Create the raised button, with a name for screen readers', () => {
    renderNav('/create/search')
    const create = screen.getByRole('link', { name: 'Create' })
    expect(create.className).toContain('bg-brand-dark')
    expect(create.className).toContain('rounded-pill')
    expect(create.getAttribute('aria-current')).toBe('page')
  })

  it('uses the soft shadow and safe-area padding instead of a black border', () => {
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav.className).toContain('shadow-nav')
    expect(nav.className).toContain('safe-area-inset-bottom')
    expect(nav.className).not.toMatch(/\bborder/)
  })
})
