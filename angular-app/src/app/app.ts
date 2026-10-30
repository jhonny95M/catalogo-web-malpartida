import { Component } from '@angular/core'
import { RouterOutlet } from '@angular/router'
import { AppNav } from './layout/app-nav'

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppNav],
  template: `
    <app-nav />
    <div class="min-h-dvh pb-16 lg:pb-0 lg:pl-24 print:p-0">
      <router-outlet />
    </div>
  `,
})
export class App {}
