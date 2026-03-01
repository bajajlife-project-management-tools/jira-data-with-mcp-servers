import { Component, OnInit, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { ApiService } from '../../core/services/api.service';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [CommonModule, RouterLink, MatCardModule, MatButtonModule, MatIconModule, MatSelectModule, MatProgressSpinnerModule, MatChipsModule],
    template: `
    <div class="page-container">
      <div class="dashboard-header">
        <h1 class="page-title">Analytics Dashboard</h1>
        <div class="header-actions">
          <mat-form-field appearance="outline" class="project-select">
            <mat-label>Select Project</mat-label>
            <mat-select [(value)]="selectedProjectId" (selectionChange)="loadDashboard()">
              <mat-option *ngFor="let p of projects" [value]="p.id">{{ p.name }} ({{ p.jira_key }})</mat-option>
            </mat-select>
          </mat-form-field>
          <button mat-raised-button color="primary" (click)="triggerSync()">
            <mat-icon>sync</mat-icon> Sync Jira
          </button>
        </div>
      </div>

      <div *ngIf="loading" class="loading-state">
        <mat-spinner diameter="40"></mat-spinner>
        <p>Loading analytics…</p>
      </div>

      <div *ngIf="!loading && dashboardData" class="animate-in">
        <!-- KPI Cards -->
        <div class="card-grid kpi-grid">
          <div class="metric-card" *ngFor="let kpi of kpis; let i = index" [style.animation-delay]="i * 0.1 + 's'">
            <div class="kpi-header">
              <mat-icon [style.color]="kpi.color">{{ kpi.icon }}</mat-icon>
              <span class="metric-label">{{ kpi.label }}</span>
            </div>
            <div class="metric-value" [style.color]="kpi.color">{{ kpi.value }}</div>
            <div class="kpi-subtext">{{ kpi.subtext }}</div>
          </div>
        </div>

        <!-- Charts Row -->
        <div class="charts-row">
          <mat-card class="chart-card">
            <mat-card-header><mat-card-title>Issues by Status</mat-card-title></mat-card-header>
            <mat-card-content>
              <canvas #statusChart></canvas>
            </mat-card-content>
          </mat-card>

          <mat-card class="chart-card">
            <mat-card-header><mat-card-title>Sprint Velocity Trend</mat-card-title></mat-card-header>
            <mat-card-content>
              <canvas #velocityChart></canvas>
            </mat-card-content>
          </mat-card>
        </div>

        <!-- Risk & Stale Issues -->
        <div class="charts-row">
          <mat-card class="info-card">
            <mat-card-header><mat-card-title>Stale Issues</mat-card-title></mat-card-header>
            <mat-card-content>
              <div *ngIf="dashboardData.staleIssues?.length === 0" class="empty-state">No stale issues — great!</div>
              <div *ngFor="let issue of dashboardData.staleIssues?.slice(0, 8)" class="stale-item">
                <div class="stale-info">
                  <span class="stale-status status-badge critical">{{ issue.current_status }}</span>
                  <span class="stale-age">{{ issue.total_age_days }}d old</span>
                </div>
                <div class="stale-days">{{ issue.days_in_status }} days in status</div>
              </div>
            </mat-card-content>
          </mat-card>

          <mat-card class="info-card">
            <mat-card-header><mat-card-title>Team Workload</mat-card-title></mat-card-header>
            <mat-card-content>
              <canvas #workloadChart></canvas>
            </mat-card-content>
          </mat-card>
        </div>
      </div>

      <div *ngIf="!loading && !dashboardData && projects.length > 0" class="empty-state-large">
        <mat-icon>bar_chart</mat-icon>
        <p>Select a project to view analytics</p>
      </div>

      <div *ngIf="!loading && projects.length === 0" class="empty-state-large">
        <mat-icon>cloud_download</mat-icon>
        <p>No projects synced yet. Click "Sync Jira" to begin.</p>
      </div>
    </div>
  `,
    styles: [`
    .dashboard-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 16px; }
    .header-actions { display: flex; gap: 12px; align-items: center; }
    .project-select { width: 280px; }

    .kpi-grid { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-bottom: 24px; }

    .kpi-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .kpi-subtext { font-size: 0.8rem; color: var(--text-muted); margin-top: 4px; }

    .charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; }
    .chart-card { background: var(--bg-card) !important; border: 1px solid var(--border-color); border-radius: var(--radius-md) !important; padding: 16px; }
    .chart-card mat-card-title { color: var(--text-primary); font-size: 1rem; font-weight: 600; }

    .info-card { background: var(--bg-card) !important; border: 1px solid var(--border-color); border-radius: var(--radius-md) !important; padding: 16px; }
    .info-card mat-card-title { color: var(--text-primary); font-size: 1rem; font-weight: 600; }

    .stale-item {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 0; border-bottom: 1px solid var(--border-color);
    }
    .stale-info { display: flex; align-items: center; gap: 8px; }
    .stale-age { font-size: 0.8rem; color: var(--accent-amber); }
    .stale-days { font-size: 0.85rem; color: var(--text-secondary); }

    .loading-state { text-align: center; padding: 60px; }
    .loading-state p { color: var(--text-muted); margin-top: 16px; }

    .empty-state { text-align: center; padding: 24px; color: var(--text-muted); }
    .empty-state-large { text-align: center; padding: 80px; }
    .empty-state-large mat-icon { font-size: 64px; width: 64px; height: 64px; color: var(--text-muted); }
    .empty-state-large p { color: var(--text-muted); margin-top: 16px; font-size: 1.1rem; }

    @media (max-width: 768px) {
      .charts-row { grid-template-columns: 1fr; }
      .kpi-grid { grid-template-columns: 1fr 1fr; }
    }
  `]
})
export class DashboardComponent implements OnInit {
    projects: any[] = [];
    selectedProjectId = '';
    dashboardData: any = null;
    loading = false;
    kpis: any[] = [];

    @ViewChild('statusChart') statusChartRef!: ElementRef<HTMLCanvasElement>;
    @ViewChild('velocityChart') velocityChartRef!: ElementRef<HTMLCanvasElement>;
    @ViewChild('workloadChart') workloadChartRef!: ElementRef<HTMLCanvasElement>;

    private charts: Chart[] = [];

    constructor(private api: ApiService) { }

    ngOnInit(): void {
        this.api.getProjects().subscribe({
            next: (res) => {
                this.projects = res.projects || [];
                if (this.projects.length > 0) {
                    this.selectedProjectId = this.projects[0].id;
                    this.loadDashboard();
                }
            },
        });
    }

    loadDashboard(): void {
        if (!this.selectedProjectId) return;
        this.loading = true;
        this.api.getDashboard(this.selectedProjectId).subscribe({
            next: (data) => {
                this.dashboardData = data;
                this.buildKPIs(data);
                this.loading = false;
                setTimeout(() => this.renderCharts(data), 100);
            },
            error: () => {
                this.loading = false;
            },
        });
    }

    triggerSync(): void {
        this.api.triggerSync().subscribe({
            next: () => { /* Sync started */ },
        });
    }

    private buildKPIs(data: any): void {
        const totalIssues = (data.issuesByStatus || []).reduce((s: number, r: any) => s + parseInt(r.count), 0);
        const staleCount = data.staleIssues?.length || 0;
        const slaBreachCount = data.slaBreaches?.length || 0;
        const latestVelocity = data.velocityTrend?.[0];

        this.kpis = [
            { icon: 'assignment', label: 'Total Issues', value: totalIssues, subtext: 'Across all statuses', color: 'var(--accent-blue)' },
            { icon: 'speed', label: 'Sprint Velocity', value: latestVelocity?.completed_points || '—', subtext: `${latestVelocity?.completed_count || 0} issues completed`, color: 'var(--accent-green)' },
            { icon: 'warning', label: 'Stale Issues', value: staleCount, subtext: '>14 days without update', color: 'var(--accent-amber)' },
            { icon: 'gpp_bad', label: 'SLA Breaches', value: slaBreachCount, subtext: 'Active breaches', color: 'var(--accent-red)' },
        ];
    }

    private renderCharts(data: any): void {
        this.charts.forEach((c) => c.destroy());
        this.charts = [];

        // Status chart
        if (this.statusChartRef && data.issuesByStatus?.length) {
            const labels = data.issuesByStatus.map((s: any) => s.status);
            const values = data.issuesByStatus.map((s: any) => parseInt(s.count));
            const colors = ['#3b82f6', '#8b5cf6', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];

            this.charts.push(new Chart(this.statusChartRef.nativeElement, {
                type: 'doughnut',
                data: { labels, datasets: [{ data: values, backgroundColor: colors.slice(0, values.length), borderWidth: 0 }] },
                options: {
                    responsive: true,
                    plugins: {
                        legend: { position: 'bottom', labels: { color: '#94a3b8', padding: 16, font: { family: 'Inter' } } },
                    },
                },
            }));
        }

        // Velocity trend
        if (this.velocityChartRef && data.velocityTrend?.length) {
            const labels = data.velocityTrend.map((v: any) => v.sprint_name || 'Sprint').reverse();
            const committed = data.velocityTrend.map((v: any) => parseFloat(v.committed_points)).reverse();
            const completed = data.velocityTrend.map((v: any) => parseFloat(v.completed_points)).reverse();

            this.charts.push(new Chart(this.velocityChartRef.nativeElement, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        { label: 'Committed', data: committed, backgroundColor: 'rgba(59,130,246,0.5)', borderColor: '#3b82f6', borderWidth: 1 },
                        { label: 'Completed', data: completed, backgroundColor: 'rgba(34,197,94,0.5)', borderColor: '#22c55e', borderWidth: 1 },
                    ],
                },
                options: {
                    responsive: true,
                    plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'Inter' } } } },
                    scales: {
                        x: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    },
                },
            }));
        }

        // Workload chart
        if (this.workloadChartRef && data.teamWorkload?.length) {
            const labels = data.teamWorkload.slice(0, 8).map((w: any) => w.username);
            const assigned = data.teamWorkload.slice(0, 8).map((w: any) => w.assigned_count);
            const completed = data.teamWorkload.slice(0, 8).map((w: any) => w.completed_count);

            this.charts.push(new Chart(this.workloadChartRef.nativeElement, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        { label: 'Assigned', data: assigned, backgroundColor: 'rgba(139,92,246,0.5)', borderColor: '#8b5cf6', borderWidth: 1 },
                        { label: 'Completed', data: completed, backgroundColor: 'rgba(6,182,212,0.5)', borderColor: '#06b6d4', borderWidth: 1 },
                    ],
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'Inter' } } } },
                    scales: {
                        x: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                    },
                },
            }));
        }
    }
}
