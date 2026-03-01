import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { ApiService } from '../../core/services/api.service';

interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    reasoning?: string;
    sources?: any[];
    timestamp: Date;
}

@Component({
    selector: 'app-chat',
    standalone: true,
    imports: [CommonModule, FormsModule, MatCardModule, MatInputModule, MatButtonModule, MatIconModule, MatSelectModule, MatProgressSpinnerModule, MatDividerModule],
    template: `
    <div class="chat-page">
      <div class="chat-sidebar">
        <h3>AI Assistant</h3>
        <p class="sidebar-desc">Ask questions about your Jira project analytics, delivery risks, and team performance.</p>

        <mat-divider></mat-divider>

        <div class="context-section">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Project Context</mat-label>
            <mat-select [(value)]="selectedProjectId">
              <mat-option value="">All Projects</mat-option>
              <mat-option *ngFor="let p of projects" [value]="p.id">{{ p.name }}</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <div class="quick-queries">
          <h4>Quick Queries</h4>
          <button mat-stroked-button *ngFor="let q of quickQueries" (click)="askQuestion(q)" class="quick-btn">
            {{ q }}
          </button>
        </div>
      </div>

      <div class="chat-main">
        <div class="messages-container" #messagesContainer>
          <div *ngFor="let msg of messages" class="message" [class.user]="msg.role === 'user'" [class.assistant]="msg.role === 'assistant'">
            <div class="message-header">
              <mat-icon>{{ msg.role === 'user' ? 'person' : 'smart_toy' }}</mat-icon>
              <span class="message-role">{{ msg.role === 'user' ? 'You' : 'AI Assistant' }}</span>
              <span class="message-time">{{ msg.timestamp | date:'shortTime' }}</span>
            </div>
            <div class="message-content" [innerHTML]="formatContent(msg.content)"></div>

            <div *ngIf="msg.reasoning && showReasoning" class="reasoning-trace">
              <div class="reasoning-header" (click)="msg._showReasoning = !msg._showReasoning">
                <mat-icon>psychology</mat-icon>
                <span>Reasoning Trace</span>
                <mat-icon>{{ msg._showReasoning ? 'expand_less' : 'expand_more' }}</mat-icon>
              </div>
              <div *ngIf="msg._showReasoning" class="reasoning-content">{{ msg.reasoning }}</div>
            </div>

            <div *ngIf="msg.sources?.length" class="sources">
              <span class="sources-label">Sources:</span>
              <span *ngFor="let s of msg.sources" class="source-chip">
                {{ s.type }} ({{ (s.similarity * 100).toFixed(0) }}%)
              </span>
            </div>
          </div>

          <div *ngIf="isTyping" class="typing-indicator">
            <mat-spinner diameter="18"></mat-spinner>
            <span>AI is analyzing…</span>
          </div>
        </div>

        <div class="input-area">
          <mat-form-field appearance="outline" class="chat-input">
            <input matInput [(ngModel)]="query" (keyup.enter)="send()" placeholder="Ask about delivery risks, bottlenecks, sprint health…" [disabled]="isTyping">
          </mat-form-field>
          <button mat-fab color="primary" (click)="send()" [disabled]="!query.trim() || isTyping">
            <mat-icon>send</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
    styles: [`
    .chat-page { display: flex; height: calc(100vh - 64px); }

    .chat-sidebar {
      width: 280px; padding: 20px; background: var(--bg-surface);
      border-right: 1px solid var(--border-color); overflow-y: auto;
    }
    .chat-sidebar h3 {
      font-size: 1.2rem; font-weight: 700; margin-bottom: 8px;
      background: var(--gradient-blue); -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .sidebar-desc { font-size: 0.85rem; color: var(--text-muted); margin-bottom: 16px; }

    .context-section { margin: 16px 0; }
    .full-width { width: 100%; }

    .quick-queries { margin-top: 16px; }
    .quick-queries h4 { font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
    .quick-btn {
      display: block; width: 100%; text-align: left; margin-bottom: 6px;
      font-size: 0.8rem; color: var(--text-secondary); border-color: var(--border-color);
    }
    .quick-btn:hover { border-color: var(--accent-blue); color: var(--accent-blue); }

    .chat-main { flex: 1; display: flex; flex-direction: column; }

    .messages-container { flex: 1; overflow-y: auto; padding: 20px; }

    .message { margin-bottom: 20px; max-width: 85%; }
    .message.user { margin-left: auto; }
    .message.assistant { margin-right: auto; }

    .message-header { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
    .message-header mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--text-muted); }
    .message-role { font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); }
    .message-time { font-size: 0.7rem; color: var(--text-muted); }

    .message-content {
      padding: 14px 18px; border-radius: var(--radius-md);
      line-height: 1.6; font-size: 0.9rem; white-space: pre-wrap;
    }
    .user .message-content { background: var(--accent-blue); color: white; border-bottom-right-radius: 4px; }
    .assistant .message-content { background: var(--bg-card); border: 1px solid var(--border-color); border-bottom-left-radius: 4px; }

    .reasoning-trace { margin-top: 8px; }
    .reasoning-header {
      display: flex; align-items: center; gap: 6px; cursor: pointer;
      font-size: 0.8rem; color: var(--accent-purple); padding: 6px;
    }
    .reasoning-content {
      font-size: 0.8rem; color: var(--text-muted); padding: 8px 12px;
      background: var(--bg-secondary); border-radius: var(--radius-sm);
      margin-top: 4px; white-space: pre-wrap;
    }

    .sources { margin-top: 8px; }
    .sources-label { font-size: 0.75rem; color: var(--text-muted); }
    .source-chip {
      display: inline-block; font-size: 0.7rem; padding: 2px 8px; margin: 2px;
      background: rgba(59,130,246,0.1); color: var(--accent-blue);
      border-radius: 12px;
    }

    .typing-indicator {
      display: flex; align-items: center; gap: 8px; padding: 12px;
      color: var(--text-muted); font-size: 0.85rem;
    }

    .input-area {
      padding: 16px 20px; border-top: 1px solid var(--border-color);
      display: flex; align-items: center; gap: 12px; background: var(--bg-secondary);
    }
    .chat-input { flex: 1; margin-bottom: -1.25em; }
  `]
})
export class ChatComponent {
    projects: any[] = [];
    selectedProjectId = '';
    query = '';
    messages: (ChatMessage & { _showReasoning?: boolean })[] = [];
    isTyping = false;
    showReasoning = true;

    quickQueries = [
        'What are the top delivery risks?',
        'Identify workflow bottlenecks',
        'Analyze sprint health',
        'Who is over-burdened on the team?',
        'Show SLA breach trends',
    ];

    constructor(private api: ApiService) {
        this.api.getProjects().subscribe({
            next: (res) => this.projects = res.projects || [],
        });
    }

    askQuestion(q: string): void {
        this.query = q;
        this.send();
    }

    send(): void {
        if (!this.query.trim() || this.isTyping) return;

        const userMsg: ChatMessage = {
            role: 'user',
            content: this.query,
            timestamp: new Date(),
        };
        this.messages.push(userMsg);
        const q = this.query;
        this.query = '';
        this.isTyping = true;

        this.api.chat(q, this.selectedProjectId || undefined).subscribe({
            next: (res) => {
                this.messages.push({
                    role: 'assistant',
                    content: res.answer,
                    reasoning: res.reasoning,
                    sources: res.sources,
                    timestamp: new Date(),
                });
                this.isTyping = false;
            },
            error: (err) => {
                this.messages.push({
                    role: 'assistant',
                    content: `Error: ${err.error?.error || 'Failed to get response'}`,
                    timestamp: new Date(),
                });
                this.isTyping = false;
            },
        });
    }

    formatContent(content: string): string {
        return content
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }
}
