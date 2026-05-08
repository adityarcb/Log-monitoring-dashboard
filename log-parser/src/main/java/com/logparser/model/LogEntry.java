package com.logparser.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import java.time.LocalDateTime;

@Document(collection = "logs")
public class LogEntry {

    @Id
    private String id;
    private LocalDateTime timestamp;
    private String level;
    private String serviceName;
    private String message;
    private String raw;
    private LocalDateTime receivedAt;

    public LogEntry() {
        this.receivedAt = LocalDateTime.now();
    }

    public LogEntry(LocalDateTime timestamp, String level, String serviceName, String message, String raw) {
        this.timestamp = timestamp;
        this.level = level;
        this.serviceName = serviceName;
        this.message = message;
        this.raw = raw;
        this.receivedAt = LocalDateTime.now();
    }

    // Getters and Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }

    public String getLevel() { return level; }
    public void setLevel(String level) { this.level = level; }

    public String getServiceName() { return serviceName; }
    public void setServiceName(String serviceName) { this.serviceName = serviceName; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getRaw() { return raw; }
    public void setRaw(String raw) { this.raw = raw; }

    public LocalDateTime getReceivedAt() { return receivedAt; }
    public void setReceivedAt(LocalDateTime receivedAt) { this.receivedAt = receivedAt; }

    @Override
    public String toString() {
        return String.format("[%s] %s %s: %s", timestamp, level, serviceName, message);
    }
}
