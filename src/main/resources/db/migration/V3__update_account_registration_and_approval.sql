ALTER TABLE roles ADD UNIQUE KEY uk_roles_id_name (id, name);

ALTER TABLE admin_bootstrap
    ADD COLUMN admin_role_id BIGINT NULL,
    ADD COLUMN admin_role_name VARCHAR(30) NOT NULL DEFAULT 'ADMIN',
    ADD CONSTRAINT ck_bootstrap_admin_role CHECK (admin_role_name = 'ADMIN');

UPDATE admin_bootstrap b
JOIN roles r ON r.name = 'ADMIN'
SET b.admin_role_id = r.id,
    b.consumed = b.consumed OR EXISTS (SELECT 1 FROM users u WHERE u.role_id = r.id)
WHERE b.id = 1;

ALTER TABLE admin_bootstrap
    MODIFY admin_role_id BIGINT NOT NULL,
    ADD CONSTRAINT fk_bootstrap_admin_role FOREIGN KEY (admin_role_id, admin_role_name)
        REFERENCES roles (id, name);

SET @admin_role_id = (SELECT admin_role_id FROM admin_bootstrap WHERE id = 1);
SET @single_admin_ddl = CONCAT(
    'ALTER TABLE users ADD COLUMN admin_slot TINYINT GENERATED ALWAYS AS ',
    '(CASE WHEN role_id = ', @admin_role_id, ' THEN 1 ELSE NULL END) STORED, ',
    'ADD CONSTRAINT uk_users_single_admin UNIQUE (admin_slot)'
);
PREPARE single_admin_stmt FROM @single_admin_ddl;
EXECUTE single_admin_stmt;
DEALLOCATE PREPARE single_admin_stmt;

ALTER TABLE users
    DROP CHECK ck_users_status,
    ADD CONSTRAINT ck_users_status CHECK (status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LOCKED')),
    ADD COLUMN approved_by BIGINT NULL,
    ADD COLUMN approved_at DATETIME(6) NULL,
    ADD COLUMN rejected_at DATETIME(6) NULL,
    ADD COLUMN rejection_reason VARCHAR(500) NULL,
    ADD COLUMN token_version BIGINT NOT NULL DEFAULT 0,
    ADD CONSTRAINT fk_users_approver FOREIGN KEY (approved_by) REFERENCES users (id);
