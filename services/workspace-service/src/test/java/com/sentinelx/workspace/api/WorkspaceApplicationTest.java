package com.sentinelx.workspace.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:workspace-application-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.sql.init.mode=always"
})
class WorkspaceApplicationTest {
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void initializesSqlSchemaAndSeedsDemoProject() {
        assertEquals(1L, jdbc.queryForObject(
                "SELECT COUNT(*) FROM projects WHERE id = 'demo-project'", Long.class));
        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM artifacts", Long.class));
    }
}
