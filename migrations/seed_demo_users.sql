INSERT OR IGNORE INTO users (id, email, password_hash, name, company, company_id, role, department, onboarding_completed) VALUES
('demo-rahul-bd-001', 'rahul@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Rahul Sharma', 'SM Auto', 'comp-precision-mfg', 'manager', 'BD', 1),
('demo-priya-bd-002', 'priya@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Priya Patel', 'SM Auto', 'comp-precision-mfg', 'manager', 'BD', 1),
('demo-amit-dev-003', 'amit@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Amit Kumar', 'SM Auto', 'comp-precision-mfg', 'manager', 'DEV', 1),
('demo-vikas-mfg-004', 'vikas@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Vikas Singh', 'SM Auto', 'comp-precision-mfg', 'manager', 'MFG_ENG', 1),
('demo-suresh-tool-005', 'suresh@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Suresh Reddy', 'SM Auto', 'comp-precision-mfg', 'manager', 'TOOL_ENG', 1),
('demo-deepak-mat-006', 'deepak@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Deepak Joshi', 'SM Auto', 'comp-precision-mfg', 'manager', 'MATERIAL', 1),
('demo-rajesh-src-007', 'rajesh@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Rajesh Gupta', 'SM Auto', 'comp-precision-mfg', 'manager', 'SOURCING', 1),
('demo-rohit-price-008', 'rohit@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Rohit Mehta', 'SM Auto', 'comp-precision-mfg', 'manager', 'PRICING', 1),
('demo-anil-mgmt-009', 'director@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Anil Kapoor', 'SM Auto', 'comp-precision-mfg', 'management', 'MGMT', 1),
('demo-sneha-bd-010', 'sneha@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Sneha Desai', 'SM Auto', 'comp-precision-mfg', 'viewer', 'BD', 1),
('demo-kiran-adm-011', 'kiran@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Kiran Patil', 'SM Auto', 'comp-precision-mfg', 'manager', 'ADMIN', 1),
('demo-admin-012', 'admin@mfgcal-demo.com', 'pbkdf2:100000:b21f6cf4e8c0742db03bd768195b6e80:d9309d36b33f29208316e973d884eeb91e7109047250582453a6f0a3a614195c', 'Admin Demo', 'SM Auto', 'comp-precision-mfg', 'admin', 'ADMIN', 1);

INSERT OR IGNORE INTO user_settings (user_id) VALUES
('demo-rahul-bd-001'),('demo-priya-bd-002'),('demo-amit-dev-003'),('demo-vikas-mfg-004'),
('demo-suresh-tool-005'),('demo-deepak-mat-006'),('demo-rajesh-src-007'),('demo-rohit-price-008'),
('demo-anil-mgmt-009'),('demo-sneha-bd-010'),('demo-kiran-adm-011'),('demo-admin-012');
