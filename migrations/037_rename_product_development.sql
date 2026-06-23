-- Migration 037: Rename Development → Product Development
-- Updates existing data. Column names in schema remain as-is for backward compatibility.

-- Update users department field
UPDATE users SET department = 'Product Development' WHERE department = 'Development';
UPDATE users SET department = 'Product Development' WHERE department = 'Engineering' AND department NOT LIKE '%Manufacturing%';

-- Update any departments table entries (if using new schema)
UPDATE departments SET department_code = 'PD', department_name = 'Product Development' WHERE department_code = 'DEV';
