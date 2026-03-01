import { Component } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { CommonModule } from '@angular/common';
import { AuthService } from './core/services/auth.service';

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [
        CommonModule, RouterOutlet, RouterLink, RouterLinkActive,
        MatSidenavModule, MatToolbarModule, MatListModule, MatIconModule, MatButtonModule,
    ],
    template: `
    <div class="app-shell" *ngIf="auth.isLoggedIn(); else loginView">
      <mat-toolbar class="app-toolbar">
        <button mat-icon-button (click)="sidenavOpen = !sidenavOpen">
          <mat-icon>menu</mat-icon>
        </button>
        <div class="toolbar-brand">
          <mat-icon class="brand-icon">analytics</mat-icon>
          <span class="brand-text">Jira Analytics</span>
        </div>
        <span class="toolbar-spacer"></span>
        <span class="user-name">{{ auth.currentUser()?.fullName }}</span>
        <button mat-icon-button (click)="auth.logout()" matTooltip="Logout">
          <mat-icon>logout</mat-icon>
        </button>
      </mat-toolbar>

      <mat-sidenav-container class="app-container">
        <mat-sidenav [opened]="sidenavOpen" mode="side" class="app-sidenav">
          <mat-nav-list>
            <a mat-list-item routerLink="/dashboard" routerLinkActive="active">
              <mat-icon matListItemIcon>dashboard</mat-icon>
              <span matListItemTitle>Dashboard</span>
            </a>
            <a mat-list-item routerLink="/chat" routerLinkActive="active">
              <mat-icon matListItemIcon>smart_toy</mat-icon>
              <span matListItemTitle>AI Assistant</span>
            </a>
            <a mat-list-item routerLink="/governance" routerLinkActive="active">
              <mat-icon matListItemIcon>shield</mat-icon>
              <span matListItemTitle>Governance</span>
            </a>
          </mat-nav-list>

          <div class="sidenav-footer">
            <div class="env-badge">
              <mat-icon>cloud</mat-icon>
              <span>Enterprise</span>
            </div>
          </div>
        </mat-sidenav>

        <mat-sidenav-content class="app-content">
          <router-outlet />
        </mat-sidenav-content>
      </mat-sidenav-container>
    </div>

    <ng-template #loginView>
      <router-outlet />
    </ng-template>
  `,
    styles: [`
    .app-shell { display: flex; flex-direction: column; height: 100vh; }

    .app-toolbar {
      position: sticky; top: 0; z-index: 100;
      backdrop-filter: blur(12px);
      background: rgba(26, 35, 50, 0.85) !important;
    }

    .toolbar-brand {
      display: flex; align-items: center; gap: 8px; margin-left: 8px;
    }
    .brand-icon { color: var(--accent-blue); }
    .brand-text { font-weight: 700; font-size: 1.1rem; }
    .toolbar-spacer { flex: 1; }
    .user-name { font-size: 0.85rem; color: var(--text-secondary); margin-right: 8px; }

    .app-container { flex: 1; }

    .app-sidenav {
      width: 240px;
      padding-top: 8px;
    }

    .app-content {
      background: var(--bg-primary);
      min-height: calc(100vh - 64px);
    }

    .sidenav-footer {
      position: absolute; bottom: 16px; left: 16px; right: 16px;
    }
    .env-badge {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; border-radius: var(--radius-sm);
      background: rgba(59, 130, 246, 0.1);
      color: var(--accent-blue); font-size: 0.8rem;
    }
  `]
})
export class AppComponent {
    sidenavOpen = true;
    constructor(public auth: AuthService) { }
}
