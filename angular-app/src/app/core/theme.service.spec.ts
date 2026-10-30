import { DOCUMENT } from '@angular/common'
import { TestBed } from '@angular/core/testing'
import { ThemeService } from './theme.service'

describe('ThemeService', () => {
  let root: HTMLElement

  beforeEach(() => {
    root = TestBed.inject(DOCUMENT).documentElement
    root.classList.remove('dark')
    localStorage.clear()
  })

  it('toggles the dark class on <html> and persists the explicit choice', () => {
    const theme = TestBed.inject(ThemeService)

    theme.toggle()
    expect(root.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')

    theme.toggle()
    expect(root.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
  })
})
