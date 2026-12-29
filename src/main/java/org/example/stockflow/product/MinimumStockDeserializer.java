package org.example.stockflow.product;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonMappingException;
import java.io.IOException;

final class MinimumStockDeserializer extends JsonDeserializer<Integer> {
    @Override
    public Integer deserialize(JsonParser parser, DeserializationContext context) throws IOException {
        if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) {
            return context.reportInputMismatch(Integer.class, "minimumStock must be a JSON integer");
        }
        return parser.getIntValue();
    }

    @Override
    public Integer getNullValue(DeserializationContext context) throws JsonMappingException {
        return context.reportInputMismatch(Integer.class, "minimumStock cannot be null");
    }

    @Override
    public Integer getAbsentValue(DeserializationContext context) {
        return null;
    }
}
