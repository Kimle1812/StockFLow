package org.example.stockflow.product;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ProductSearchKeywordTest {
    @Test
    void trimsOnlyOuterWhitespaceAndEscapesLikeMetacharacters() {
        assertNull(ProductSearchKeyword.containsPattern(null));
        assertNull(ProductSearchKeyword.containsPattern(" \u00a0\t\uFEFF"));
        assertEquals("%Nước  suối!_50!%!!%", ProductSearchKeyword.containsPattern(" \u00a0Nước  suối_50%!\t"));
        assertEquals("%O'Reilly%", ProductSearchKeyword.containsPattern("O'Reilly"));
    }

    @Test
    void countsUnicodeCodePointsAfterNormalization() {
        String limit = "💧".repeat(100);
        assertEquals("%" + limit + "%", ProductSearchKeyword.containsPattern(" " + limit + " "));
        assertThrows(InvalidProductKeyword.class, () -> ProductSearchKeyword.containsPattern(limit + "💧"));
    }
}
