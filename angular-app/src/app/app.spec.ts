import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { App } from './app'

describe('App', () => {
  it('renders the navigation and the routed content area', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] })
    const fixture = TestBed.createComponent(App)
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement

    expect(el.querySelector('app-nav')).not.toBeNull()
    expect(el.querySelector('router-outlet')).not.toBeNull()
  })
})
