import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatBadgeModule } from '@angular/material/badge';
import { ApiService } from '../../core/services/api.service';

@Component({
    selector: 'app-governance',
    standalone: true,
    imports: [CommonModule, MatCardModule, MatButtonModule, MatIconModule, MatSelectModule, MatProgressSpinnerModule, MatTableModule, MatChipsModule, MatBadgeModule],
    template: `
    <div class="page-container">
      <div class="dashboard-header">
        <h1 class="page-title">Governance Monitor</h1>
        <div class="header-actions">
          <mat-form-field appearance="outline" class="project-select">
            <mat-label>Project</mat-label>
            <mat-select [(value)]="selectedProjectId" (selectionChange)="loadGovernance()">
              <mat-option *ngFor="let p of projects" [value]="p.id">{{ p.name }}</mat-option>
            </mat-select>
          </mat-form-field>
          <button mat-raised-button color="warn" (click)="runScan()" [disabled]="scanning || !selectedProjectId">
            <mat-icon>security</mat-icon> Run Compliance Scan
          </button>
        </div>
      </div>

      <div *ngIf="scanning" class="loading-state">
        <mat-spinner diameter="40"></mat-spinner>
        <p>Scanning for compliance violations…</p>
      </div>

      <div *ngIf="!scanning && summary" class="animate-in">
        <!-- Severity Overview -->
        <div class="card-grid" style="grid-template-columns: repeat(4, 1fr); margin-bottom: 24px;">
          <div *ngFor="let sev of summary.violationsBySeverity" class="metric-card">
            <div class="metric-label">{{ sev.severity | uppercase }}</div>
            <div class="metric-value" [class]="'severity-' + sev.severity">{{ sev.count }}</div>
          </div>
        </div>

        <!-- Violations by Type -->
        <mat-card class="violations-card">
          <mat-card-header>
            <mat-card-title>Violations by Type</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="violation-type-row" *ngFor="let vt of summary.violationsByType">
              <div class="violation-type-bar">
                <div class="bar-fill" [style.width.%]="getBarWidth(vt.count)" [class]="'bar-' + getBarColor(vt.violation_type)"></div>
              </div>
              <span class="violation-type-name">{{ formatViolationType(vt.violation_type) }}</span>
              <span class="violation-type-count">{{ vt.count }}</span>
            </div>
          </mat-card-content>
        </mat-card>

        <!-- Recent Violations Table -->
        <mat-card class="violations-card" style="margin-top: 20px;">
          <mat-card-header>
            <mat-card-title>Recent Violations</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <table mat-table [dataSource]="summary.recentViolations || []" class="violations-table">
              <ng-container matColumnDef="jira_key">
                <th mat-header-cell *matHeaderCellDef>Issue</th>
                <td mat-cell *matCellDef="let v">{{ v.jira_key }}</td>
              </ng-container>
              <ng-container matColumnDef="violation_type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let v">{{ formatViolationType(v.violation_type) }}</td>
              </ng-container>
              <ng-container matColumnDef="severity">
                <th mat-header-cell *matHeaderCellDef>Severity</th>
                <td mat-cell *matCellDef="let v">
                  <span class="status-badge" [class]="getSeverityClass(v.severity)">{{ v.severity }}</span>
                </td>
              </ng-container>
              <ng-container matColumnDef="description">
                <th mat-header-cell *matHeaderCellDef>Description</th>
                <td mat-cell *matCellDef="let v">{{ v.description }}</td>
              </ng-container>
              <ng-container matColumnDef="detected_at">
                <th mat-header-cell *matHeaderCellDef>Detected</th>
                <td mat-cell *matCellDef="let v">{{ v.detected_at | date:'short' }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
            </table>
          </mat-card-content>
        </mat-card>
      </div>

      <!-- Scan Results -->
      <div *ngIf="!scanning && scanResults" class="animate-in" style="margin-top: 24px;">
        <mat-card class="violations-card scan-results">
          <mat-card-header>
            <mat-card-title>
              <mat-icon>check_circle</mat-icon> Scan Complete — {{ scanResults.totalViolations }} violations found
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="scan-summary">
              <div class="scan-stat">
                <span class="scan-stat-value">{{ scanResults.missingFields.count }}</span>
                <span class="scan-stat-label">Missing Fields</span>
              </div>
              <div class="scan-stat">
                <span class="scan-stat-value">{{ scanResults.improperTransitions.count }}</span>
                <span class="scan-stat-label">Invalid Transitions</span>
              </div>
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
    styles: [`
    .dashboard-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 16px; }
    .header-actions { display: flex; gap: 12px; align-items: center; }
    .project-select { width: 280px; }

    .severity-critical { color: var(--accent-red); }
    .severity-high { color: var(--accent-amber); }
    .severity-medium { color: var(--accent-blue); }
    .severity-low { color: var(--accent-green); }

    .violations-card {
      background: var(--bg-card) !important; border: 1px solid var(--border-color);
      border-radius: var(--radius-md) !important; padding: 16px;
    }
    .violations-card mat-card-title { color: var(--text-primary); font-size: 1rem; font-weight: 600; }

    .violation-type-row { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .violation-type-bar { flex: 1; height: 8px; background: var(--bg-secondary); border-radius: 4px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 4px; transition: width 0.5s ease; }
    .bar-red { background: var(--accent-red); }
    .bar-amber { background: var(--accent-amber); }
    .bar-blue { background: var(--accent-blue); }
    .violation-type-name { width: 180px; font-size: 0.85rem; color: var(--text-secondary); }
    .violation-type-count { font-weight: 700; color: var(--text-primary); }

    .violations-table { width: 100%; background: transparent !important; }
    .violations-table th { color: var(--text-muted) !important; font-size: 0.8rem; border-bottom-color: var(--border-color) !important; }
    .violations-table td { color: var(--text-secondary) !important; font-size: 0.85rem; border-bottom-color: var(--border-color) !important; }

    .loading-state { text-align: center; padding: 60px; }
    .loading-state p { color: var(--text-muted); margin-top: 16px; }

    .scan-results mat-card-title { display: flex; align-items: center; gap: 8px; }
    .scan-results mat-icon { color: var(--accent-green); }
    .scan-summary { display: flex; gap: 32px; margin-top: 16px; }
    .scan-stat { text-align: center; }
    .scan-stat-value { display: block; font-size: 2rem; font-weight: 700; color: var(--accent-amber); }
    .scan-stat-label { font-size: 0.85rem; color: var(--text-muted); }
  `]
})
export class GovernanceComponent implements OnInit {
    projects: any[] = [];
    selectedProjectId = '';
    summary: any = null;
    scanResults: any = null;
    scanning = false;
    displayedColumns = ['jira_key', 'violation_type', 'severity', 'description', 'detected_at'];

    constructor(private api: ApiService) { }

    ngOnInit(): void {
        this.api.getProjects().subscribe({
            next: (res) => {
                this.projects = res.projects || [];
                if (this.projects.length > 0) {
                    this.selectedProjectId = this.projects[0].id;
                    this.loadGovernance();
                }
            },
        });
    }

    loadGovernance(): void {
        if (!this.selectedProjectId) return;
        this.api.getGovernanceSummary(this.selectedProjectId).subscribe({
            next: (data) => this.summary = data,
        });
    }

    runScan(): void {
        this.scanning = true;
        this.scanResults = null;
        this.api.triggerGovernanceScan(this.selectedProjectId).subscribe({
            next: (data) => {
                this.scanResults = data;
                this.scanning = false;
                this.loadGovernance();
            },
            error: () => this.scanning = false,
        });
    }

    formatViolationType(type: string): string {
        return type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
    }

    getBarWidth(count: number): number {
        const max = Math.max(...(this.summary?.violationsByType?.map((v: any) => v.count) || [1]));
        return (count / max) * 100;
    }

    getBarColor(type: string): string {
        if (type.includes('transition')) return 'red';
        if (type.includes('missing')) return 'amber';
        return 'blue';
    }

    getSeverityClass(severity: string): string {
        if (['critical', 'high'].includes(severity)) return 'critical';
        if (severity === 'medium') return 'warning';
        return 'info';
    }
}
