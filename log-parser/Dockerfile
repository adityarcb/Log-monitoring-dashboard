# Multi-stage Dockerfile for Log Parser
# Stage 1: Build with Maven
FROM maven:3.9-eclipse-temurin-17 AS builder

WORKDIR /app

# Copy pom.xml first for dependency caching
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Copy source code and build
COPY src ./src
RUN mvn clean package -DskipTests -B

# Stage 2: Runtime with JRE only
FROM eclipse-temurin:17-jre

WORKDIR /app

# Copy the built jar from builder stage
COPY --from=builder /app/target/log-parser-1.0.0.jar app.jar

# Spring Boot configuration via environment variables
ENV SPRING_DATA_MONGODB_URI=mongodb://mongodb:27017/logsdb
ENV SPRING_DATA_REDIS_HOST=redis
ENV SPRING_DATA_REDIS_PORT=6379

ENTRYPOINT ["java", "-jar", "app.jar"]
