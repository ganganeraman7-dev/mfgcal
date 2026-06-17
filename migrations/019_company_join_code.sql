-- Add company join code for public email users
ALTER TABLE companies ADD COLUMN join_code TEXT;

-- Remove gmail.com as a company domain (it's a public domain)
UPDATE companies SET domain = NULL WHERE domain IN ('gmail.com','outlook.com','yahoo.com','hotmail.com');
