-- V043: Auth session persistence (Remember Me) and Google action ticket context (CoVie V4 Phases 01-02)
ALTER TABLE auth_sessions
    ADD COLUMN IF NOT EXISTS persistent BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE auth_action_tickets
    ADD COLUMN IF NOT EXISTS remember_me BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS return_to VARCHAR(512);
