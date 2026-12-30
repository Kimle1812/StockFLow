package org.example.stockflow.supplier;

public final class SupplierCodeConflict extends RuntimeException {
    SupplierCodeConflict() {
        super("Mã nhà cung cấp đã tồn tại.");
    }
}
