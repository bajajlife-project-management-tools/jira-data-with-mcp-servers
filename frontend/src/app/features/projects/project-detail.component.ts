import { Component, OnInit, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { ApiService } from '../../core/services/api.service';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
    selector: 'app-project-detail',
    standalone: true,
    imports: [CommonModule, MatCardModule, MatButtonModule, MatIconModule, MatTabsModule, MatProgressSpinnerModule, MatChipsModule],
    template: `
    <div class="page-container">
      <div *ngIf="loading" class="loading-state">
        <mat-spinner diameter="40"></mat-spinner>
      </div>

      <div *ngIf="project" class="animate-in">
        <div class="project-header">
          <div>
            <h1 class="page-title">{{ project.name }}</h1>
            <p class="project-key">{{ project.jira_key }} · {{ project.project_type }}</p>
          </div>
          <div class="project-actions">
            <button mat-raised-button (click)="analyzeRisk()">
              <mat-icon>warning</mat-icon> Risk Analysis
            </button>
            <button mat-raised-button (click)="analyzeBottlenecks()">
              <mat-icon>speed</mat-icon> Bottlenecks
            </button>
            <button mat-raised-button (click)="analyzeProductivity()">
              <mat-icon>group</mat-icon> Productivity
            </button>
          </div>
        </div>

        <!-- Issue Stats Summary -->
        <div class="card-grid" style="margin-bottom: 24px;">
          <div class="metric-card" *ngFor="let stat of issueStatsSummary">
            <div class="metric-label">{{ stat.label }}</div>
            <div class="metric-value" [style.color]="stat.color">{{ stat.value }}</div>
          </div>
        </div>

        <mat-tab-group animationDuration="200ms" class="detail-tabs">
          <!-- Issue Distribution Tab -->
          <mat-tab label="Issue Distribution">
            <div class="tab-content">
              <canvas #distributionChart></canvas>
            </div>
          </mat-tab>

          <!-- AI Analysis Tab -->
          <mat-tab label="AI Analysis">
            <div class="tab-content">
              <div *ngIf="aiAnalyzing" class="loading-state">
                <mat-spinner diameter="30"></mat-spinner>
                <p>AI is analyzing…</p>
              </div>
              <div *ngIf="aiAnalysis" class="ai-analysis-result">
                <div class="analysis-content" [innerHTML]="formatAnalysis(aiAnalysis.analysis)"></div>
                <div *ngIf="aiAnalysis.metrics" class="analysis-metrics">
                  <h4>Supporting Metrics</h4>
                  <pre>{{ aiAnalysis.metrics | json }}</pre>
                </div>
              </div>
              <div *ngIf="!aiAnalyzing && !aiAnalysis" class="empty-state">
                Click one of the analysis buttons above to run AI analysis.
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      </div>
    </div>
  `,
    styles: [`
    .project-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; flex-wrap: wrap; gap: 16px; }
    .project-key { color: var(--text-muted); font-size: 0.9rem; }
    .project-actions { display: flex; gap: 8px; flex-wrap: wrap; }

    .detail-tabs ::ng-deep .mat-mdc-tab { color: var(--text-secondary) !important; }
    .detail-tabs ::ng-deep .mat-mdc-tab.mdc-tab--active { color: var(--accent-blue) !important; }
    .detail-tabs ::ng-deep .mdc-tab-indicator__content--underline { border-color: var(--accent-blue) !important; }

    .tab-content { padding: 24px 0; }

    .ai-analysis-result { padding: 16px; }
    .analysis-content {
      background: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-md);
      padding: 20px; line-height: 1.7; white-space: pre-wrap; font-size: 0.9rem;
    }
    .analysis-metrics { margin-top: 16px; }
    .analysis-metrics h4 { color: var(--text-secondary); margin-bottom: 8px; }
    .analysis-metrics pre { background: var(--bg-secondary); padding: 12px; border-radius: var(--radius-sm); font-size: 0.8rem; overflow-x: auto; color: var(--text-secondary); }

    .loading-state { text-align: center; padding: 40px; }
    .loading-state p { color: var(--text-muted); margin-top: 12px; }
    .empty-state { text-align: center; padding: 40px; color: var(--text-muted); }
  `]
})
export class ProjectDetailComponent implements OnInit {
    project: any = null;
    issueStats: any[] = [];
    issueStatsSummary: any[] = [];
    loading = true;
    aiAnalysis: any = null;
    aiAnalyzing = false;

    @ViewChild('distributionChart') distributionChartRef!: ElementRef<HTMLCanvasElement>;
    private chart?: Chart;

    constructor(private api: ApiService, private route: ActivatedRoute) { }

    ngOnInit(): void {
        const projectId = this.route.snapshot.paramMap.get('id') || '';
        this.api.getProject(projectId).subscribe({
            next: (data) => {
                this.project = data.project;
                this.issueStats = data.issueStats || [];
                this.buildSummary();
                this.loading = false;
                setTimeout(() => this.renderChart(), 100);
            },
            error: () => this.loading = false,
        });
    }

    private buildSummary(): void {
        const byStatus: Record<string, number> = {};
        let totalPoints = 0;
        for (const stat of this.issueStats) {
            byStatus[stat.status] = (byStatus[stat.status] || 0) + parseInt(stat.count);
            totalPoints += parseFloat(stat.points || 0);
        }
        const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
        const done = byStatus['Done'] || 0;

        this.issueStatsSummary = [
            { label: 'Total Issues', value: total, color: 'var(--accent-blue)' },
            { label: 'Completed', value: done, color: 'var(--accent-green)' },
            { label: 'Total Story Points', value: totalPoints.toFixed(0), color: 'var(--accent-purple)' },
            { label: 'Completion Rate', value: total > 0 ? `${Math.round((done / total) * 100)}%` : '—', color: 'var(--accent-cyan)' },
        ];
    }

    private renderChart(): void {
        if (!this.distributionChartRef) return;
        this.chart?.destroy();

        const grouped: Record<string, number> = {};
        for (const stat of this.issueStats) {
            grouped[stat.issue_type] = (grouped[stat.issue_type] || 0) + parseInt(stat.count);
        }

        const labels = Object.keys(grouped);
        const values = Object.values(grouped);
        const colors = ['#3b82f6', '#8b5cf6', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4'];

        this.chart = new Chart(this.distributionChartRef.nativeElement, {
            type: 'pie',
            data: { labels, datasets: [{ data: values, backgroundColor: colors.slice(0, values.length), borderWidth: 0 }] },
            options: {
                responsive: true,
                plugins: { legend: { position: 'right', labels: { color: '#94a3b8', padding: 16, font: { family: 'Inter' } } } },
            },
        });
    }

    analyzeRisk(): void {
        this.aiAnalyzing = true;
        this.aiAnalysis = null;
        this.api.getRiskAnalysis(this.project.id).subscribe({
            next: (data) => { this.aiAnalysis = data; this.aiAnalyzing = false; },
            error: () => this.aiAnalyzing = false,
        });
    }

    analyzeBottlenecks(): void {
        this.aiAnalyzing = true;
        this.aiAnalysis = null;
        this.api.getBottlenecks(this.project.id).subscribe({
            next: (data) => { this.aiAnalysis = data; this.aiAnalyzing = false; },
            error: () => this.aiAnalyzing = false,
        });
    }

    analyzeProductivity(): void {
        this.aiAnalyzing = true;
        this.aiAnalysis = null;
        this.api.getProductivity(this.project.id).subscribe({
            next: (data) => { this.aiAnalysis = data; this.aiAnalyzing = false; },
            error: () => this.aiAnalyzing = false,
        });
    }

    formatAnalysis(text: string): string {
        return (text || '')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }
}
