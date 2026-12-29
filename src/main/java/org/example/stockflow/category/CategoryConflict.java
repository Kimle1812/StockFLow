package org.example.stockflow.category;

import java.sql.SQLException;
import org.springframework.dao.DataIntegrityViolationException;

public final class CategoryConflict extends RuntimeException {
    private final String code;
    private final String field;

    private CategoryConflict(String code, String field, String message) {
        super(message);
        this.code = code;
        this.field = field;
    }

    static CategoryConflict duplicateCode() {
        return new CategoryConflict("CATEGORY_CODE_ALREADY_EXISTS", "code", "Mã danh mục đã tồn tại.");
    }

    static CategoryConflict duplicateName() {
        return new CategoryConflict("CATEGORY_NAME_ALREADY_EXISTS", "name", "Tên danh mục đã tồn tại.");
    }

    static RuntimeException fromWriteFailure(DataIntegrityViolationException error) {
        if (error.getMostSpecificCause() instanceof SQLException sql && sql.getErrorCode() == 1062) {
            String message = sql.getMessage();
            if (hasKey(message, "uk_categories_code")) return duplicateCode();
            if (hasKey(message, "uk_categories_name")) return duplicateName();
        }
        return error;
    }

    private static boolean hasKey(String message, String key) {
        return message != null && (message.endsWith("for key '" + key + "'")
                || message.endsWith("for key 'categories." + key + "'"));
    }

    public String code() { return code; }
    public String field() { return field; }
}
