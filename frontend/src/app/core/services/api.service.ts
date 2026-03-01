import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiService {
    constructor(private http: HttpClient) { }

    // ── Projects ──────────────────────────────────
    getProjects(): Observable<any> {
        return this.http.get('/api/projects');
    }

    getProject(id: string): Observable<any> {
        return this.http.get(`/api/projects/${id}`);
    }

    triggerSync(): Observable<any> {
        return this.http.post('/api/projects/sync', {});
    }

    getProjectIssues(projectId: string, params?: any): Observable<any> {
        return this.http.get(`/api/projects/${projectId}/issues`, { params });
    }

    // ── Analytics ─────────────────────────────────
    getDashboard(projectId: string): Observable<any> {
        return this.http.get(`/api/analytics/dashboard/${projectId}`);
    }

    getRiskAnalysis(projectId: string): Observable<any> {
        return this.http.get(`/api/analytics/risk/${projectId}`);
    }

    getBottlenecks(projectId: string): Observable<any> {
        return this.http.get(`/api/analytics/bottlenecks/${projectId}`);
    }

    getSprintHealth(sprintId: string): Observable<any> {
        return this.http.get(`/api/analytics/sprint-health/${sprintId}`);
    }

    getProductivity(projectId: string): Observable<any> {
        return this.http.get(`/api/analytics/productivity/${projectId}`);
    }

    calculateCycleTime(projectId: string): Observable<any> {
        return this.http.post(`/api/analytics/calculate/cycle-time/${projectId}`, {});
    }

    calculateSLA(projectId: string, slaHours?: number): Observable<any> {
        return this.http.post(`/api/analytics/calculate/sla/${projectId}`, { slaHours });
    }

    // ── Chat ──────────────────────────────────────
    chat(query: string, projectId?: string): Observable<any> {
        return this.http.post('/api/chat', { query, projectId });
    }

    // ── Governance ────────────────────────────────
    getGovernanceSummary(projectId: string): Observable<any> {
        return this.http.get(`/api/governance/summary/${projectId}`);
    }

    triggerGovernanceScan(projectId: string): Observable<any> {
        return this.http.post(`/api/governance/scan/${projectId}`, {});
    }
}
