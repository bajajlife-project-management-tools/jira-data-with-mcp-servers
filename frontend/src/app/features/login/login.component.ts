import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [CommonModule, FormsModule, MatCardModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
    template: `
    <div class="login-page">
      <div class="login-container animate-in">
        <div class="login-header">
          <mat-icon class="login-logo">analytics</mat-icon>
          <h1>Jira Analytics</h1>
          <p>AI-Powered Project Intelligence</p>
        </div>

        <mat-card class="login-card">
          <mat-card-content>
            <div class="form-group">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Email</mat-label>
                <input matInput type="email" [(ngModel)]="email" placeholder="you@company.com">
                <mat-icon matPrefix>email</mat-icon>
              </mat-form-field>
            </div>

            <div class="form-group">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Password</mat-label>
                <input matInput [type]="showPassword ? 'text' : 'password'" [(ngModel)]="password">
                <mat-icon matPrefix>lock</mat-icon>
                <button mat-icon-button matSuffix (click)="showPassword = !showPassword">
                  <mat-icon>{{ showPassword ? 'visibility_off' : 'visibility' }}</mat-icon>
                </button>
              </mat-form-field>
            </div>

            <div *ngIf="isRegister" class="form-group">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Full Name</mat-label>
                <input matInput [(ngModel)]="fullName" placeholder="John Doe">
                <mat-icon matPrefix>person</mat-icon>
              </mat-form-field>
            </div>

            <div *ngIf="error" class="error-msg">{{ error }}</div>

            <button mat-raised-button color="primary" class="login-btn" (click)="submit()" [disabled]="loading">
              <mat-spinner *ngIf="loading" diameter="20"></mat-spinner>
              <span *ngIf="!loading">{{ isRegister ? 'Create Account' : 'Sign In' }}</span>
            </button>

            <div class="toggle-mode">
              <button mat-button (click)="isRegister = !isRegister; error = ''">
                {{ isRegister ? 'Already have an account? Sign In' : 'Need an account? Register' }}
              </button>
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
    styles: [`
    .login-page {
      height: 100vh; display: flex; align-items: center; justify-content: center;
      background: var(--bg-primary);
      background-image: radial-gradient(ellipse at 20% 50%, rgba(59,130,246,0.08) 0%, transparent 50%),
                        radial-gradient(ellipse at 80% 20%, rgba(139,92,246,0.06) 0%, transparent 50%);
    }
    .login-container { width: 100%; max-width: 420px; padding: 20px; }
    .login-header { text-align: center; margin-bottom: 32px; }
    .login-logo { font-size: 48px; width: 48px; height: 48px; color: var(--accent-blue); }
    .login-header h1 {
      font-size: 1.5rem; font-weight: 700; margin-top: 12px;
      background: var(--gradient-blue); -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .login-header p { color: var(--text-muted); font-size: 0.9rem; margin-top: 4px; }
    .login-card {
      background: var(--bg-card) !important; border: 1px solid var(--border-color);
      border-radius: var(--radius-lg) !important; padding: 24px 16px;
    }
    .full-width { width: 100%; }
    .form-group { margin-bottom: 8px; }
    .login-btn { width: 100%; height: 48px; font-size: 1rem; font-weight: 600; border-radius: var(--radius-sm) !important; }
    .toggle-mode { text-align: center; margin-top: 16px; }
    .toggle-mode button { color: var(--accent-blue); font-size: 0.85rem; }
    .error-msg { color: var(--accent-red); text-align: center; margin-bottom: 12px; font-size: 0.85rem; }
  `]
})
export class LoginComponent {
    email = '';
    password = '';
    fullName = '';
    showPassword = false;
    isRegister = false;
    loading = false;
    error = '';

    constructor(private auth: AuthService, private router: Router) { }

    submit(): void {
        this.loading = true;
        this.error = '';

        const observable = this.isRegister
            ? this.auth.register(this.email, this.password, this.fullName)
            : this.auth.login(this.email, this.password);

        observable.subscribe({
            next: (res) => {
                this.auth.setSession(res.token, res.user);
                this.router.navigate(['/dashboard']);
            },
            error: (err) => {
                this.error = err.error?.error || 'Authentication failed';
                this.loading = false;
            },
        });
    }
}
