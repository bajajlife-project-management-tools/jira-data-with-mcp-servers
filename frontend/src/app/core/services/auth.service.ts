import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

interface User {
    id: string;
    email: string;
    fullName: string;
    role: string;
    permissions: string[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
    private readonly TOKEN_KEY = 'jira_analytics_token';
    private user = signal<User | null>(null);

    currentUser = computed(() => this.user());
    isLoggedIn = computed(() => !!this.getToken());

    constructor(private http: HttpClient, private router: Router) {
        this.loadUser();
    }

    private loadUser(): void {
        const token = this.getToken();
        if (token) {
            this.http.get<{ user: User }>('/api/auth/me').subscribe({
                next: (res) => this.user.set(res.user),
                error: () => this.logout(),
            });
        }
    }

    login(email: string, password: string) {
        return this.http.post<{ token: string; user: User }>('/api/auth/login', { email, password });
    }

    register(email: string, password: string, fullName: string) {
        return this.http.post<{ token: string; user: User }>('/api/auth/register', { email, password, fullName });
    }

    setSession(token: string, user: User): void {
        localStorage.setItem(this.TOKEN_KEY, token);
        this.user.set(user);
    }

    getToken(): string | null {
        return localStorage.getItem(this.TOKEN_KEY);
    }

    logout(): void {
        localStorage.removeItem(this.TOKEN_KEY);
        this.user.set(null);
        this.router.navigate(['/login']);
    }
}
