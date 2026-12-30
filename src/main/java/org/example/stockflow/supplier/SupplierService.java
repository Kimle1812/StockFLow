package org.example.stockflow.supplier;

import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import org.example.stockflow.auth.AuthenticatedUser;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

@Service
class SupplierService {
    private final SupplierRepository suppliers;

    SupplierService(SupplierRepository suppliers) {
        this.suppliers = suppliers;
    }

    @Transactional
    public SupplierResponse create(AuthenticatedUser user, CreateSupplierRequest request) {
        if (user == null || !"ADMIN".equals(user.role())) throw new AccessDeniedException("Supplier access denied");
        if (suppliers.existsByCode(request.code())) throw new SupplierCodeConflict();
        var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
        try {
            return suppliers.saveAndFlush(new Supplier(request, now)).toResponse();
        } catch (DataIntegrityViolationException error) {
            if (error.getMostSpecificCause() instanceof SQLException sql && sql.getErrorCode() == 1062
                    && sql.getMessage() != null && (sql.getMessage().endsWith("for key 'suppliers.uk_suppliers_code'")
                    || sql.getMessage().endsWith("for key 'uk_suppliers_code'"))) {
                throw new SupplierCodeConflict();
            }
            throw error;
        }
    }

    @Transactional(readOnly = true)
    public SupplierResponse getById(String rawId, AuthenticatedUser user) {
        long id = parseId(rawId);
        if (user == null) throw new AccessDeniedException("Supplier access denied");
        var supplier = switch (user.role()) {
            case "ADMIN" -> suppliers.findById(id);
            case "STAFF" -> suppliers.findByIdAndStatus(id, SupplierStatus.ACTIVE);
            default -> throw new AccessDeniedException("Supplier access denied");
        };
        return supplier.map(Supplier::toResponse).orElseThrow(SupplierDetailException::notFound);
    }

    @Transactional
    public SupplierResponse update(String rawId, AuthenticatedUser user, UpdateSupplierRequest request) {
        if (user == null || !"ADMIN".equals(user.role())) throw new AccessDeniedException("Supplier access denied");
        var supplier = suppliers.findByIdForUpdate(parseId(rawId)).orElseThrow(SupplierDetailException::notFound);
        supplier.updateDetails(request, LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS));
        return supplier.toResponse();
    }

    @Transactional
    public SupplierResponse updateStatus(String rawId, AuthenticatedUser user, SupplierStatus target) {
        if (user == null || !"ADMIN".equals(user.role())) throw new AccessDeniedException("Supplier access denied");
        var supplier = suppliers.findByIdForUpdate(parseId(rawId)).orElseThrow(SupplierDetailException::notFound);
        supplier.changeStatus(target, LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS));
        return supplier.toResponse();
    }

    private static long parseId(String rawId) {
        if (!rawId.matches("[0-9]+")) throw SupplierDetailException.invalidId();
        try {
            long id = Long.parseLong(rawId);
            if (id > 0) return id;
        } catch (NumberFormatException overflow) {
            throw SupplierDetailException.invalidId();
        }
        throw SupplierDetailException.invalidId();
    }

    @Transactional(readOnly = true)
    public SupplierPageResponse list(AuthenticatedUser user, MultiValueMap<String, String> params) {
        var query = SupplierQuery.parse(params, isAdmin(user));
        return SupplierPageResponse.from(suppliers.search(query.status(), query.pattern(), query.page()));
    }

    @Transactional(readOnly = true)
    public SupplierStatisticsResponse statistics(AuthenticatedUser user) {
        if (!isAdmin(user)) {
            long active = suppliers.countByStatus(SupplierStatus.ACTIVE);
            return new SupplierStatisticsResponse(active, active, null);
        }
        var totals = suppliers.countAllStatuses(SupplierStatus.ACTIVE);
        return new SupplierStatisticsResponse(totals.getTotal(), totals.getActive(), totals.getTotal() - totals.getActive());
    }

    private static boolean isAdmin(AuthenticatedUser user) {
        if (user == null || (!"ADMIN".equals(user.role()) && !"STAFF".equals(user.role()))) {
            throw new AccessDeniedException("Supplier access denied");
        }
        return "ADMIN".equals(user.role());
    }
}
