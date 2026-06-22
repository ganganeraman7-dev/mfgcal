-- FTG Development Portal Demo Data Seed
-- Requires: company_id from existing user session
-- Run after: migrations 022-028

-- Use the first company in the system
-- We'll use a variable approach with subqueries

-- ============ CUSTOMERS (15) ============
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-01', u.company_id, 'Tata Motors', 'Rajesh Sharma', 'rajesh.sharma@tatamotors.com', '+91 20 6613 5000', '2024-06-01', '2024-06-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-02', u.company_id, 'Mahindra & Mahindra', 'Priya Deshmukh', 'priya.deshmukh@mahindra.com', '+91 22 2490 1441', '2024-06-01', '2024-06-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-03', u.company_id, 'Maruti Suzuki', 'Anil Gupta', 'anil.gupta@maruti.co.in', '+91 124 471 8000', '2024-07-01', '2024-07-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-04', u.company_id, 'Honda Cars India', 'Kenji Tanaka', 'kenji.tanaka@honda.co.in', '+91 120 255 9000', '2024-07-15', '2024-07-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-05', u.company_id, 'Toyota Kirloskar', 'Venkat Raman', 'venkat.raman@toyota.co.in', '+91 80 6619 1000', '2024-08-01', '2024-08-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-06', u.company_id, 'Volkswagen India', 'Hans Mueller', 'hans.mueller@vw.co.in', '+91 20 6740 0000', '2024-08-15', '2024-08-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-07', u.company_id, 'Skoda Auto India', 'Martin Novak', 'martin.novak@skoda.co.in', '+91 20 6740 0100', '2024-09-01', '2024-09-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-08', u.company_id, 'Force Motors', 'Suresh Patil', 'suresh.patil@forcemotors.com', '+91 20 2714 6800', '2024-09-15', '2024-09-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-09', u.company_id, 'Bajaj Auto', 'Nitin Joshi', 'nitin.joshi@bajajauto.co.in', '+91 20 2740 7000', '2024-10-01', '2024-10-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-10', u.company_id, 'TVS Motor', 'Karthik Sundaram', 'karthik.sundaram@tvsmotor.com', '+91 44 2840 7000', '2024-10-15', '2024-10-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-11', u.company_id, 'Hyundai Motor India', 'Park Jin-ho', 'park.jinho@hyundai.co.in', '+91 44 4500 8000', '2024-11-01', '2024-11-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-12', u.company_id, 'Kia India', 'Lee Sung-min', 'lee.sungmin@kia.co.in', '+91 40 4500 9000', '2024-11-15', '2024-11-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-13', u.company_id, 'MG Motor India', 'Zhang Wei', 'zhang.wei@mgmotor.co.in', '+91 79 6137 0000', '2024-12-01', '2024-12-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-14', u.company_id, 'Tata Motors EV', 'Amit Desai', 'amit.desai@tatamotorsev.com', '+91 20 6613 6000', '2025-01-01', '2025-01-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at)
SELECT 'ftg-cust-15', u.company_id, 'Stellantis India', 'Pierre Dubois', 'pierre.dubois@stellantis.co.in', '+91 44 3920 0000', '2025-01-15', '2025-01-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;

-- ============ VENDORS (25) ============
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-01', u.company_id, 'ABC Tooling Pvt Ltd', 'VND-001', 'Ramesh Kumar', 'ramesh@abctooling.com', '+91 20 2563 1000', 'active', '2024-06-01', '2024-06-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-02', u.company_id, 'Precision Engineering Works', 'VND-002', 'Sunil Patil', 'sunil@precisioneng.in', '+91 20 2456 7890', 'active', '2024-06-01', '2024-06-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-03', u.company_id, 'Apex Fixture Solutions', 'VND-003', 'Vikram Singh', 'vikram@apexfixtures.com', '+91 124 456 7890', 'active', '2024-06-15', '2024-06-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-04', u.company_id, 'Sigma Gauges & Tools', 'VND-004', 'Manoj Deshmukh', 'manoj@sigmagauges.com', '+91 20 2789 4561', 'active', '2024-07-01', '2024-07-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-05', u.company_id, 'Global Tool Room', 'VND-005', 'Ashok Mehta', 'ashok@globaltoolroom.com', '+91 22 2867 3400', 'active', '2024-07-01', '2024-07-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-06', u.company_id, 'Techno Tooling Industries', 'VND-006', 'Sandeep Rao', 'sandeep@technotooling.in', '+91 80 2345 6789', 'active', '2024-07-15', '2024-07-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-07', u.company_id, 'Prime Engineering Corp', 'VND-007', 'Deepak Jain', 'deepak@primeeng.co.in', '+91 20 2678 9012', 'active', '2024-08-01', '2024-08-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-08', u.company_id, 'Diamond Die & Mould', 'VND-008', 'Prakash Kulkarni', 'prakash@diamonddie.com', '+91 20 2456 1234', 'active', '2024-08-01', '2024-08-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-09', u.company_id, 'Shree Engineering', 'VND-009', 'Ganesh Mane', 'ganesh@shreeeng.com', '+91 20 2789 5678', 'active', '2024-08-15', '2024-08-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-10', u.company_id, 'National Tool Works', 'VND-010', 'Rajendra Shah', 'rajendra@nationaltool.in', '+91 22 2890 1234', 'active', '2024-09-01', '2024-09-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-11', u.company_id, 'Ace Precision Tools', 'VND-011', 'Vijay Thakur', 'vijay@aceprecision.com', '+91 124 567 8901', 'delayed', '2024-09-01', '2024-09-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-12', u.company_id, 'Star Fixtures Pvt Ltd', 'VND-012', 'Mahesh Gupta', 'mahesh@starfixtures.com', '+91 20 2567 8901', 'active', '2024-09-15', '2024-09-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-13', u.company_id, 'Ultra Gauge Systems', 'VND-013', 'Arun Patel', 'arun@ultragauge.com', '+91 79 2345 6789', 'active', '2024-10-01', '2024-10-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-14', u.company_id, 'Metro Tool & Die', 'VND-014', 'Sanjay Verma', 'sanjay@metrotooldie.com', '+91 120 456 7890', 'delayed', '2024-10-01', '2024-10-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-15', u.company_id, 'Excel Manufacturing', 'VND-015', 'Harish Nair', 'harish@excelmfg.in', '+91 44 2890 1234', 'active', '2024-10-15', '2024-10-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-16', u.company_id, 'Bharat Tool Room', 'VND-016', 'Dinesh Kumar', 'dinesh@bharattoolroom.com', '+91 20 2678 5678', 'active', '2024-11-01', '2024-11-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-17', u.company_id, 'Sharda Engineering', 'VND-017', 'Mohan Das', 'mohan@shardaeng.com', '+91 22 2567 1234', 'critical', '2024-11-01', '2024-11-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-18', u.company_id, 'Reliable Fixtures', 'VND-018', 'Kishore Reddy', 'kishore@reliablefixtures.in', '+91 40 2345 6789', 'active', '2024-11-15', '2024-11-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-19', u.company_id, 'Om Sai Tooling', 'VND-019', 'Sachin Jadhav', 'sachin@omsaitooling.com', '+91 20 2890 5678', 'active', '2024-12-01', '2024-12-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-20', u.company_id, 'Prayag Engineering', 'VND-020', 'Naveen Mishra', 'naveen@prayageng.com', '+91 571 234 5678', 'active', '2024-12-01', '2024-12-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-21', u.company_id, 'Dura Tools India', 'VND-021', 'Anand Iyer', 'anand@duratools.in', '+91 44 2678 9012', 'active', '2025-01-01', '2025-01-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-22', u.company_id, 'Sagar Precision', 'VND-022', 'Rohit Sagar', 'rohit@sagarprecision.com', '+91 20 2456 9012', 'active', '2025-01-15', '2025-01-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-23', u.company_id, 'Jay Tooling Services', 'VND-023', 'Jayant Patil', 'jayant@jaytooling.com', '+91 20 2345 1234', 'delayed', '2025-02-01', '2025-02-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-24', u.company_id, 'Kiran Fixture Works', 'VND-024', 'Kiran Bhosale', 'kiran@kiranfixtures.in', '+91 20 2567 5678', 'active', '2025-02-15', '2025-02-15' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at)
SELECT 'ftg-vend-25', u.company_id, 'Zenith Gauges', 'VND-025', 'Suresh Rathi', 'suresh@zenithgauges.com', '+91 20 2890 9012', 'active', '2025-03-01', '2025-03-01' FROM users u WHERE u.company_id IS NOT NULL LIMIT 1;
