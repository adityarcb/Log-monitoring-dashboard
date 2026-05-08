package com.logparser.service;

import com.logparser.model.LogEntry;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class LogParserService {

    private static final Pattern LOG_PATTERN = Pattern.compile(
        "^(\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(DEBUG|INFO|WARN|ERROR|CRITICAL)\\s+(\\S+)\\s+(.+)$"
    );

    private static final DateTimeFormatter TIMESTAMP_FORMAT =
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Autowired
    private MongoTemplate mongoTemplate;

    /**
     * Parse a raw log string into a structured LogEntry.
     * If parsing fails, returns a LogEntry with level=UNKNOWN and the raw string as the message.
     */
    public LogEntry parseLogLine(String rawLine) {
        if (rawLine == null || rawLine.trim().isEmpty()) {
            LogEntry entry = new LogEntry();
            entry.setTimestamp(LocalDateTime.now());
            entry.setLevel("UNKNOWN");
            entry.setServiceName("unknown");
            entry.setMessage("");
            entry.setRaw(rawLine != null ? rawLine : "");
            return entry;
        }

        String trimmed = rawLine.trim();
        Matcher matcher = LOG_PATTERN.matcher(trimmed);

        if (matcher.matches()) {
            LocalDateTime timestamp = LocalDateTime.parse(matcher.group(1).trim(), TIMESTAMP_FORMAT);
            String level = matcher.group(2);
            String serviceName = matcher.group(3);
            String message = matcher.group(4);

            return new LogEntry(timestamp, level, serviceName, message, trimmed);
        } else {
            // Malformed log line
            LogEntry entry = new LogEntry();
            entry.setTimestamp(LocalDateTime.now());
            entry.setLevel("UNKNOWN");
            entry.setServiceName("unknown");
            entry.setMessage(trimmed);
            entry.setRaw(trimmed);
            return entry;
        }
    }

    /**
     * Continuously consume logs from Redis queue, parse them, and store in MongoDB.
     */
    public void startConsuming() {
        System.out.println("[Log Parser] Consuming from Redis queue 'log-queue'...");

        while (!Thread.currentThread().isInterrupted()) {
            try {
                // BLPOP with 5 second timeout
                String rawLog = redisTemplate.opsForList().leftPop("log-queue", 5, TimeUnit.SECONDS);

                if (rawLog != null) {
                    LogEntry entry = parseLogLine(rawLog);
                    mongoTemplate.save(entry);
                    System.out.println("[Parsed & Stored] " + entry);
                }
            } catch (Exception e) {
                System.err.println("[Error] Failed to process log: " + e.getMessage());
                try {
                    Thread.sleep(2000);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
    }
}
