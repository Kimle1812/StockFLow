package org.example.stockflow.auth;

import jakarta.validation.Validator;
import java.time.Clock;
import java.time.LocalDateTime;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnNotWebApplication;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AdminBootstrap {
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder encoder;
    private final Validator validator;

    AdminBootstrap(JdbcTemplate jdbc, UserRepository users, RoleRepository roles,
                   PasswordEncoder encoder, Validator validator) {
        this.jdbc = jdbc;
        this.users = users;
        this.roles = roles;
        this.encoder = encoder;
        this.validator = validator;
    }

    @Transactional
    public void initialize(String fullName, String email, String password) {
        var input = new RegisterRequest(fullName, email, password, password, true);
        if (!validator.validate(input).isEmpty() || PasswordPolicy.exceedsBcryptLimit(password)) {
            throw new IllegalArgumentException("Cấu hình thông tin khởi tạo ADMIN không hợp lệ.");
        }
        Boolean consumed = jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1 FOR UPDATE", Boolean.class);
        if (!Boolean.FALSE.equals(consumed) || users.existsByRoleName(Role.Name.ADMIN)) {
            throw new IllegalStateException("Quyền khởi tạo ADMIN đã đóng.");
        }
        Role role = roles.findByName(Role.Name.ADMIN).orElseThrow();
        users.saveAndFlush(new User(input.fullName(), input.email(), encoder.encode(password),
                role, User.Status.ACTIVE, LocalDateTime.now(Clock.systemUTC())));
        jdbc.update("UPDATE admin_bootstrap SET consumed=TRUE WHERE id=1");
    }
}

@Configuration(proxyBeanMethods = false)
@ConditionalOnNotWebApplication
@ConditionalOnProperty(name = "stockflow.admin-bootstrap.enabled", havingValue = "true")
class AdminBootstrapCommand implements ApplicationRunner {
    private final AdminBootstrap bootstrap;

    AdminBootstrapCommand(AdminBootstrap bootstrap) {
        this.bootstrap = bootstrap;
    }

    @Override
    public void run(ApplicationArguments args) {
        bootstrap.initialize(System.getenv("ADMIN_BOOTSTRAP_FULL_NAME"),
                System.getenv("ADMIN_BOOTSTRAP_EMAIL"), System.getenv("ADMIN_BOOTSTRAP_PASSWORD"));
        System.out.println("Đã khởi tạo ADMIN.");
    }
}
