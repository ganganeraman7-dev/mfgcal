-- Onboarding completed flag
ALTER TABLE users ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1;
-- New users will get 0 from createUser; existing users default to 1 (already onboarded)
