-- =============================================
-- Jira Analytics Platform — Full Schema
-- =============================================

-- ── Auth & RBAC ────────────────────────────────
CREATE TABLE IF NOT EXISTS roles (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB NOT NULL DEFAULT '[]',
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email         VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(255) NOT NULL,
    role_id       UUID REFERENCES roles(id),
    is_active     BOOLEAN DEFAULT true,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ── Jira Data ──────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    jira_id         VARCHAR(50) UNIQUE NOT NULL,
    jira_key        VARCHAR(20) UNIQUE NOT NULL,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    lead            VARCHAR(255),
    project_type    VARCHAR(50),
    last_synced_at  TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sprints (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    jira_id         INTEGER UNIQUE NOT NULL,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    state           VARCHAR(20) NOT NULL,  -- active, closed, future
    start_date      TIMESTAMPTZ,
    end_date        TIMESTAMPTZ,
    complete_date   TIMESTAMPTZ,
    goal            TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS issues (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    jira_id             VARCHAR(50) UNIQUE NOT NULL,
    jira_key            VARCHAR(30) NOT NULL,
    project_id          UUID REFERENCES projects(id) ON DELETE CASCADE,
    sprint_id           UUID REFERENCES sprints(id) ON DELETE SET NULL,
    issue_type          VARCHAR(50) NOT NULL,
    summary             TEXT NOT NULL,
    description         TEXT,
    status              VARCHAR(100) NOT NULL,
    priority            VARCHAR(50),
    assignee            VARCHAR(255),
    reporter            VARCHAR(255),
    labels              TEXT[],
    components          TEXT[],
    story_points        NUMERIC(10,2),
    original_estimate   INTEGER,  -- seconds
    time_spent          INTEGER,  -- seconds
    resolution          VARCHAR(100),
    resolution_date     TIMESTAMPTZ,
    created_date        TIMESTAMPTZ NOT NULL,
    updated_date        TIMESTAMPTZ,
    due_date            TIMESTAMPTZ,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS issue_transitions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id        UUID REFERENCES issues(id) ON DELETE CASCADE,
    from_status     VARCHAR(100),
    to_status       VARCHAR(100) NOT NULL,
    author          VARCHAR(255),
    duration_seconds BIGINT,  -- time spent in from_status
    transitioned_at TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS issue_comments (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id    UUID REFERENCES issues(id) ON DELETE CASCADE,
    jira_id     VARCHAR(50) UNIQUE NOT NULL,
    author      VARCHAR(255) NOT NULL,
    body        TEXT NOT NULL,
    created_date TIMESTAMPTZ NOT NULL,
    updated_date TIMESTAMPTZ,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Analytics Metrics ──────────────────────────
CREATE TABLE IF NOT EXISTS cycle_time_metrics (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id        UUID REFERENCES issues(id) ON DELETE CASCADE,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    sprint_id       UUID REFERENCES sprints(id) ON DELETE SET NULL,
    cycle_time_hours NUMERIC(12,2),
    lead_time_hours  NUMERIC(12,2),
    in_progress_hours NUMERIC(12,2),
    review_hours     NUMERIC(12,2),
    testing_hours    NUMERIC(12,2),
    calculated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sprint_velocity (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sprint_id       UUID REFERENCES sprints(id) ON DELETE CASCADE,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    committed_points NUMERIC(10,2) DEFAULT 0,
    completed_points NUMERIC(10,2) DEFAULT 0,
    committed_count  INTEGER DEFAULT 0,
    completed_count  INTEGER DEFAULT 0,
    added_mid_sprint INTEGER DEFAULT 0,
    removed_count    INTEGER DEFAULT 0,
    carry_over_count INTEGER DEFAULT 0,
    calculated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sla_breaches (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id        UUID REFERENCES issues(id) ON DELETE CASCADE,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    breach_type     VARCHAR(100) NOT NULL,
    sla_target_hours NUMERIC(10,2),
    actual_hours    NUMERIC(10,2),
    breached_at     TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS issue_aging (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id        UUID REFERENCES issues(id) ON DELETE CASCADE,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    current_status  VARCHAR(100) NOT NULL,
    days_in_status  INTEGER NOT NULL,
    total_age_days  INTEGER NOT NULL,
    is_stale        BOOLEAN DEFAULT false,
    calculated_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_workload (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    sprint_id       UUID REFERENCES sprints(id) ON DELETE SET NULL,
    username        VARCHAR(255) NOT NULL,
    assigned_count  INTEGER DEFAULT 0,
    in_progress_count INTEGER DEFAULT 0,
    completed_count INTEGER DEFAULT 0,
    story_points    NUMERIC(10,2) DEFAULT 0,
    avg_cycle_time_hours NUMERIC(12,2),
    calculated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ── Governance ─────────────────────────────────
CREATE TABLE IF NOT EXISTS governance_violations (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    issue_id        UUID REFERENCES issues(id) ON DELETE CASCADE,
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    violation_type  VARCHAR(100) NOT NULL,
    severity        VARCHAR(20) NOT NULL,  -- critical, high, medium, low
    description     TEXT NOT NULL,
    detected_at     TIMESTAMPTZ DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Vector Embeddings ──────────────────────────
CREATE TABLE IF NOT EXISTS embeddings (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_type     VARCHAR(50) NOT NULL,   -- issue, comment, rca, retrospective
    source_id       UUID NOT NULL,
    content_hash    VARCHAR(64) NOT NULL,
    content_preview TEXT,
    embedding       vector(1536),
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Audit Log ──────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(100) NOT NULL,
    resource_type   VARCHAR(100),
    resource_id     VARCHAR(255),
    query_text      TEXT,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    response_status INTEGER,
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Sync State ─────────────────────────────────
CREATE TABLE IF NOT EXISTS sync_state (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
    last_sync_at    TIMESTAMPTZ,
    last_issue_updated TIMESTAMPTZ,
    sync_status     VARCHAR(20) DEFAULT 'idle',
    error_message   TEXT,
    issues_synced   INTEGER DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Indexes ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_issues_project ON issues(project_id);
CREATE INDEX IF NOT EXISTS idx_issues_sprint ON issues(sprint_id);
CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_assignee ON issues(assignee);
CREATE INDEX IF NOT EXISTS idx_issues_jira_key ON issues(jira_key);
CREATE INDEX IF NOT EXISTS idx_transitions_issue ON issue_transitions(issue_id);
CREATE INDEX IF NOT EXISTS idx_transitions_at ON issue_transitions(transitioned_at);
CREATE INDEX IF NOT EXISTS idx_comments_issue ON issue_comments(issue_id);
CREATE INDEX IF NOT EXISTS idx_cycle_project ON cycle_time_metrics(project_id);
CREATE INDEX IF NOT EXISTS idx_velocity_sprint ON sprint_velocity(sprint_id);
CREATE INDEX IF NOT EXISTS idx_sla_project ON sla_breaches(project_id);
CREATE INDEX IF NOT EXISTS idx_aging_project ON issue_aging(project_id);
CREATE INDEX IF NOT EXISTS idx_workload_username ON user_workload(username);
CREATE INDEX IF NOT EXISTS idx_governance_project ON governance_violations(project_id);
CREATE INDEX IF NOT EXISTS idx_governance_type ON governance_violations(violation_type);
CREATE INDEX IF NOT EXISTS idx_embeddings_source ON embeddings(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

-- Vector similarity search index (IVFFlat for speed)
CREATE INDEX IF NOT EXISTS idx_embeddings_vector ON embeddings
    USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ── Seed Default Roles ─────────────────────────
INSERT INTO roles (name, permissions) VALUES
    ('admin', '["*"]'),
    ('analyst', '["read:projects","read:analytics","read:governance","use:chat"]'),
    ('viewer', '["read:projects","read:analytics"]')
ON CONFLICT (name) DO NOTHING;
