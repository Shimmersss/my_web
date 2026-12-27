CREATE TABLE IF NOT EXISTS article (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    content TEXT,
    create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    update_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(120) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    credits INT NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_sessions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(96) NOT NULL UNIQUE,
    csrf_token VARCHAR(96) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS invite_codes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    credits INT NOT NULL DEFAULT 0,
    max_uses INT NOT NULL DEFAULT 1,
    used_count INT NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_by BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NULL,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS credit_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    amount INT NOT NULL,
    balance_after INT NOT NULL,
    kind VARCHAR(32) NOT NULL,
    task_type VARCHAR(32),
    task_id VARCHAR(64),
    related_transaction_id BIGINT,
    note VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS daily_checkins (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    checkin_date DATE NOT NULL,
    deck_version VARCHAR(64) NULL,
    card_id VARCHAR(64) NULL,
    tarot_payload TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_daily_checkin_user_date UNIQUE (user_id, checkin_date),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(96) PRIMARY KEY,
    setting_value VARCHAR(255) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS guestbook_entries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    parent_id BIGINT NULL,
    author_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS guestbook_likes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    entry_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_guestbook_like_entry_user UNIQUE (entry_id, user_id),
    FOREIGN KEY (entry_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS guestbook_notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    recipient_id BIGINT NOT NULL,
    actor_id BIGINT NOT NULL,
    entry_id BIGINT NOT NULL,
    notification_type VARCHAR(16) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL,
    CONSTRAINT uk_guestbook_notification_once UNIQUE (recipient_id, actor_id, entry_id, notification_type),
    FOREIGN KEY (recipient_id) REFERENCES users(id),
    FOREIGN KEY (actor_id) REFERENCES users(id),
    FOREIGN KEY (entry_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS matchmaking_profiles (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    payload TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matchmaking_reports (
    id VARCHAR(36) PRIMARY KEY,
    profile_id VARCHAR(36) NOT NULL,
    user_id BIGINT NOT NULL,
    report_payload MEDIUMTEXT NOT NULL,
    source_version VARCHAR(64) NOT NULL,
    report_version VARCHAR(64) NULL,
    title VARCHAR(64) NULL,
    personality_label VARCHAR(160) NULL,
    total_score DOUBLE NULL,
    level VARCHAR(20) NULL,
    city VARCHAR(64) NULL,
    has_image BOOLEAN NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES matchmaking_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matchmaking_trial_codes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code_hash VARCHAR(64) NOT NULL UNIQUE,
    code_plain VARCHAR(64) NULL,
    code_suffix VARCHAR(4) NOT NULL,
    guest_user_id BIGINT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'UNUSED',
    active_task_id VARCHAR(36) NULL,
    report_id VARCHAR(36) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMP NOT NULL,
    redeemed_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (guest_user_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matchmaking_daily_usage (
    user_id BIGINT NOT NULL,
    usage_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, usage_date),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- One durable refund claim per original spend, including concurrent compensators.
CREATE TABLE IF NOT EXISTS credit_refund_claims (
    spend_id BIGINT PRIMARY KEY,
    FOREIGN KEY (spend_id) REFERENCES credit_transactions(id)
);

-- Transactional source of truth; JSON files are imported only for legacy recovery.
CREATE TABLE IF NOT EXISTS matchmaking_tasks (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    payload TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matchmaking_tarot_draws (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    deck_version VARCHAR(64) NOT NULL,
    cards_json TEXT NOT NULL,
    spread_id VARCHAR(24) NULL,
    topic_id VARCHAR(24) NULL,
    reading_context TEXT NULL,
    deck_order_json TEXT NULL,
    pick_positions TEXT NULL,
    picked_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    consumed_task_id VARCHAR(36) NULL,
    consumed_report_id VARCHAR(36) NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS moonlit_collections (
    user_id BIGINT NOT NULL,
    card_id VARCHAR(32) NOT NULL,
    acquisitions INT NOT NULL DEFAULT 0,
    display_theme INT NOT NULL DEFAULT 0,
    first_acquired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, card_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS moonlit_draws (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    card_id VARCHAR(32) NOT NULL,
    method VARCHAR(16) NOT NULL,
    result_type VARCHAR(16) NOT NULL,
    acquisition_count INT NOT NULL,
    draw_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, method, draw_date, id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS moonlit_draw_receipts (
  user_id BIGINT NOT NULL,
  request_id VARCHAR(36) NOT NULL,
  slot_no INT NOT NULL,
  quantity INT NOT NULL,
  unit_price INT NOT NULL,
  batch_id VARCHAR(36) NOT NULL,
  spend_id BIGINT,
  draw_id VARCHAR(36) NOT NULL UNIQUE,
  PRIMARY KEY (user_id, request_id, slot_no),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (draw_id) REFERENCES moonlit_draws(id)
);

CREATE TABLE IF NOT EXISTS moonlit_variant_migrations (
    user_id BIGINT NOT NULL,
    card_id VARCHAR(32) NOT NULL,
    migrated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, card_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
