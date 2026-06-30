-- =====================================================
-- Smart Solid-Waste Bin Fill-Level Monitoring
-- MySQL Database Schema
-- =====================================================

CREATE DATABASE IF NOT EXISTS smart_bin_db;
USE smart_bin_db;

-- ---------------------------------------------------
-- Users (operators / admins who log in to the dashboard)
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'operator') NOT NULL DEFAULT 'operator',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------
-- Bins (the physical bins fitted with sensor nodes)
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS bins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sensor_id VARCHAR(50) NOT NULL UNIQUE,   -- matches the ID the ESP32 sends, e.g. "BIN01"
    bin_name VARCHAR(100) NOT NULL,
    location VARCHAR(150),
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    bin_height_cm INT DEFAULT 100,           -- full physical height of bin, used to convert distance -> fill %
    alert_threshold INT DEFAULT 80,          -- % at which an alert is triggered
    status ENUM('active', 'inactive', 'maintenance') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------
-- Readings (every fill-level reading received from a bin)
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS readings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    bin_id INT NOT NULL,
    distance_cm DECIMAL(6,2) NOT NULL,       -- raw ultrasonic distance reading
    fill_level INT NOT NULL,                 -- computed 0-100 %
    battery_voltage DECIMAL(4,2) DEFAULT NULL,
    rssi INT DEFAULT NULL,                   -- LoRa signal strength, optional but useful
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE CASCADE,
    INDEX idx_bin_time (bin_id, recorded_at)
);

-- ---------------------------------------------------
-- Alerts (auto-generated when a bin crosses its threshold)
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bin_id INT NOT NULL,
    fill_level INT NOT NULL,
    message VARCHAR(255),
    resolved TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE CASCADE
);

-- ---------------------------------------------------
-- Seed: 5 demo bins matching the deliverable (minimum 5 units)
-- ---------------------------------------------------
INSERT INTO bins (sensor_id, bin_name, location, latitude, longitude, bin_height_cm, alert_threshold)
VALUES
('BIN01', 'Kariakoo Market - Gate A', 'Kariakoo Market', -6.8190, 39.2730, 100, 80),
('BIN02', 'Kariakoo Market - Gate B', 'Kariakoo Market', -6.8195, 39.2735, 100, 80),
('BIN03', 'Tandika Market - Main', 'Tandika Market', -6.8650, 39.2480, 100, 80),
('BIN04', 'Mwenge Market - North', 'Mwenge Market', -6.7720, 39.2440, 100, 80),
('BIN05', 'Buguruni Market - East', 'Buguruni Market', -6.8210, 39.2880, 100, 80)
ON DUPLICATE KEY UPDATE bin_name = VALUES(bin_name);
