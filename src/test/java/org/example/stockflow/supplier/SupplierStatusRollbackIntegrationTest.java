package org.example.stockflow.supplier;

import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.example.stockflow.IsolatedMySql;
import org.example.stockflow.auth.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ContextConfiguration(initializers = IsolatedMySql.class)
class SupplierStatusRollbackIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired SupplierService service;
    @Autowired PlatformTransactionManager transactions;
    @Autowired EntityManager entities;

    @Test
    void rollsBackFlushedStatusAndTimestampWhenTransactionFails() {
        assertEquals("stockflow_mini_test", jdbc.queryForObject("SELECT DATABASE()", String.class));
        String code = "SUP-STATUS-RB-" + UUID.randomUUID().toString().substring(0, 8);
        try {
            jdbc.update("""
                    INSERT INTO suppliers(code,name,status,created_at,updated_at)
                    VALUES (?,'Rollback fixture','ACTIVE','2026-01-01','2026-01-02')
                    """, code);
            Long id = jdbc.queryForObject("SELECT id FROM suppliers WHERE code=?", Long.class, code);
            String snapshot = "SELECT * FROM suppliers WHERE id=?";
            var before = jdbc.queryForMap(snapshot, id);
            var admin = new AuthenticatedUser(1L, "Rollback fixture", "rollback@example.invalid", "ADMIN", 0L);
            var failure = assertThrows(IllegalStateException.class, () -> new TransactionTemplate(transactions).executeWithoutResult(tx -> {
                var changed = service.updateStatus(id.toString(), admin, SupplierStatus.INACTIVE);
                entities.flush();
                assertEquals(SupplierStatus.INACTIVE, changed.status());
                var staged = jdbc.queryForMap(snapshot, id);
                assertEquals("INACTIVE", staged.get("status"));
                assertNotEquals(before.get("updated_at"), staged.get("updated_at"));
                throw new IllegalStateException("Intentional rollback after flush");
            }));
            assertEquals("Intentional rollback after flush", failure.getMessage());
            assertEquals(before, jdbc.queryForMap(snapshot, id));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }
}
