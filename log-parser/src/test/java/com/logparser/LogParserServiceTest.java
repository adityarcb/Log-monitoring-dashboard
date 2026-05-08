package com.logparser;

import com.logparser.model.LogEntry;
import com.logparser.service.LogParserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.DisplayName;

import static org.junit.jupiter.api.Assertions.*;

class LogParserServiceTest {

    private LogParserService parserService;

    @BeforeEach
    void setUp() {
        parserService = new LogParserService();
    }

    @Test
    @DisplayName("Valid log string parses correctly with all fields")
    void testValidLogParsing() {
        String raw = "2025-04-18 14:23:01 ERROR payment-service Connection refused";
        LogEntry entry = parserService.parseLogLine(raw);

        assertNotNull(entry);
        assertNotNull(entry.getTimestamp());
        assertEquals(2025, entry.getTimestamp().getYear());
        assertEquals(4, entry.getTimestamp().getMonthValue());
        assertEquals(18, entry.getTimestamp().getDayOfMonth());
        assertEquals(14, entry.getTimestamp().getHour());
        assertEquals(23, entry.getTimestamp().getMinute());
        assertEquals(1, entry.getTimestamp().getSecond());
        assertEquals("ERROR", entry.getLevel());
        assertEquals("payment-service", entry.getServiceName());
        assertEquals("Connection refused", entry.getMessage());
    }

    @Test
    @DisplayName("ERROR level string produces level field equals ERROR")
    void testErrorLevel() {
        String raw = "2025-04-18 14:23:01 ERROR auth-service Authentication failed";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("ERROR", entry.getLevel());
        assertEquals("auth-service", entry.getServiceName());
        assertEquals("Authentication failed", entry.getMessage());
    }

    @Test
    @DisplayName("CRITICAL level string produces level field equals CRITICAL")
    void testCriticalLevel() {
        String raw = "2025-04-18 14:23:01 CRITICAL database-service Disk full";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("CRITICAL", entry.getLevel());
        assertEquals("database-service", entry.getServiceName());
        assertEquals("Disk full", entry.getMessage());
    }

    @Test
    @DisplayName("DEBUG level string produces level field equals DEBUG")
    void testDebugLevel() {
        String raw = "2025-04-18 14:23:01 DEBUG api-gateway Request received for /health";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("DEBUG", entry.getLevel());
        assertEquals("api-gateway", entry.getServiceName());
        assertEquals("Request received for /health", entry.getMessage());
    }

    @Test
    @DisplayName("INFO level string produces level field equals INFO")
    void testInfoLevel() {
        String raw = "2025-04-18 14:23:01 INFO user-service User login successful";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("INFO", entry.getLevel());
        assertEquals("user-service", entry.getServiceName());
        assertEquals("User login successful", entry.getMessage());
    }

    @Test
    @DisplayName("WARN level string produces level field equals WARN")
    void testWarnLevel() {
        String raw = "2025-04-18 14:23:01 WARN cache-service Cache miss rate high";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("WARN", entry.getLevel());
        assertEquals("cache-service", entry.getServiceName());
        assertEquals("Cache miss rate high", entry.getMessage());
    }

    @Test
    @DisplayName("Malformed string without timestamp produces UNKNOWN level with raw string as message")
    void testMalformedInput() {
        String raw = "This is not a valid log line at all";
        LogEntry entry = parserService.parseLogLine(raw);

        assertNotNull(entry);
        assertEquals("UNKNOWN", entry.getLevel());
        assertEquals(raw, entry.getMessage());
        assertEquals("unknown", entry.getServiceName());
    }

    @Test
    @DisplayName("Empty string input does not throw exception and returns UNKNOWN entry")
    void testEmptyString() {
        LogEntry entry = parserService.parseLogLine("");

        assertNotNull(entry);
        assertEquals("UNKNOWN", entry.getLevel());
        assertEquals("", entry.getMessage());
        assertEquals("unknown", entry.getServiceName());
    }

    @Test
    @DisplayName("Null input does not throw exception and returns UNKNOWN entry")
    void testNullInput() {
        LogEntry entry = parserService.parseLogLine(null);

        assertNotNull(entry);
        assertEquals("UNKNOWN", entry.getLevel());
        assertEquals("", entry.getMessage());
        assertEquals("unknown", entry.getServiceName());
    }

    @Test
    @DisplayName("Log with extra whitespace in message parses correctly")
    void testExtraWhitespace() {
        String raw = "2025-04-18 14:23:01 INFO web-server   Multiple   spaces   in   message";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("INFO", entry.getLevel());
        assertEquals("web-server", entry.getServiceName());
        assertTrue(entry.getMessage().contains("Multiple"));
    }

    @Test
    @DisplayName("Partial timestamp produces UNKNOWN level")
    void testPartialTimestamp() {
        String raw = "2025-04-18 ERROR payment-service Missing time portion";
        LogEntry entry = parserService.parseLogLine(raw);

        assertEquals("UNKNOWN", entry.getLevel());
        assertEquals(raw, entry.getMessage());
    }
}
