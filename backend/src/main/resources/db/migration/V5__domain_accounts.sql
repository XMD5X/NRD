ALTER TABLE users ADD COLUMN domain_account boolean NOT NULL DEFAULT false;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_password_matches_account_type CHECK (
    (domain_account AND password_hash IS NULL) OR (NOT domain_account AND password_hash IS NOT NULL)
);
