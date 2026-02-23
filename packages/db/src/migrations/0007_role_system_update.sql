-- Migrate user roles
UPDATE users SET role = 'admin' WHERE role = 'ffi_admin';
UPDATE users SET role = 'sender_manager' WHERE role = 'ffi_planner';
UPDATE users SET role = 'transporter_manager' WHERE role = 'vendor_planner';
UPDATE users SET role = 'transporter_driver' WHERE role = 'driver';
DELETE FROM users WHERE role = 'krani';

-- Migrate organization types
UPDATE organizations SET type = 'sender' WHERE type = 'shipper';
