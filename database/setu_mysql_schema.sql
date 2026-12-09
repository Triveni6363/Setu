-- SETU Normalized MySQL Schema Reference (database: setu_db)
-- Note: The live cloud workspace runs the identical normalized schema on embedded SQLite (data/setu_db.sqlite).
-- Use this DDL file if you also wish to provision the same schema in a local MySQL 8+ instance.

CREATE DATABASE IF NOT EXISTS setu_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE setu_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('citizen', 'admin') NOT NULL DEFAULT 'citizen',
  accepted_terms TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_settings (
  setting_key VARCHAR(120) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  mobile_number VARCHAR(20) NULL,
  age INT NULL,
  gender ENUM('Female', 'Male', 'Other', 'Prefer not to say') NULL,
  district VARCHAR(120) NOT NULL DEFAULT 'Bagalkote',
  occupation VARCHAR(150) NULL,
  annual_family_income DECIMAL(14, 2) NULL,
  category ENUM('General', 'OBC', 'SC', 'ST', 'EWS', 'Minority', 'Other') NULL,
  is_pwd TINYINT(1) NOT NULL DEFAULT 0,
  is_artisan TINYINT(1) NOT NULL DEFAULT 0,
  is_street_vendor TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS schemes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scheme_code VARCHAR(60) NOT NULL UNIQUE,
  scheme_name VARCHAR(255) NOT NULL,
  agency VARCHAR(200) NOT NULL,
  level ENUM('Central', 'State') NOT NULL,
  state VARCHAR(100) NULL,
  description TEXT NOT NULL,
  scheme_types JSON NOT NULL,
  eligible_categories JSON NOT NULL,
  gender VARCHAR(50) NULL,
  min_age INT NULL,
  max_age INT NULL,
  max_family_income DECIMAL(14, 2) NULL,
  min_loan DECIMAL(14, 2) NULL,
  max_loan DECIMAL(14, 2) NULL,
  interest VARCHAR(255) NULL,
  repayment VARCHAR(255) NULL,
  benefits JSON NOT NULL,
  eligibility_requirements JSON NOT NULL,
  available_through_private_lenders TINYINT(1) NULL,
  verification ENUM('Official', 'Secondary', 'Needs Check') NOT NULL,
  notes TEXT NULL,
  last_checked DATE NULL,
  INDEX idx_schemes_agency (agency),
  INDEX idx_schemes_verification (verification)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scheme_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scheme_id INT NOT NULL,
  document_name VARCHAR(255) NOT NULL,
  is_mandatory TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_doc_scheme FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE,
  INDEX idx_doc_scheme (scheme_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scheme_sources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scheme_id INT NOT NULL,
  source_label VARCHAR(200) NOT NULL,
  source_url VARCHAR(500) NOT NULL,
  CONSTRAINT fk_source_scheme FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE,
  INDEX idx_source_scheme (scheme_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS channel_partners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partner_name VARCHAR(200) NOT NULL,
  partner_type VARCHAR(100) NOT NULL,
  district VARCHAR(100) NOT NULL,
  taluk VARCHAR(100) NOT NULL,
  address TEXT NOT NULL,
  contact_phone VARCHAR(60) NOT NULL,
  contact_email VARCHAR(150) NULL,
  latitude DECIMAL(10, 7) NOT NULL,
  longitude DECIMAL(10, 7) NOT NULL,
  supported_schemes TEXT NULL,
  is_demo_data TINYINT(1) NOT NULL DEFAULT 1,
  INDEX idx_partner_district (district),
  INDEX idx_partner_type (partner_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recommendation_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  funding_purpose VARCHAR(150) NOT NULL,
  desired_loan_amount DECIMAL(14, 2) NULL,
  eligible_count INT NOT NULL DEFAULT 0,
  potentially_eligible_count INT NOT NULL DEFAULT 0,
  recommended_scheme_codes JSON NOT NULL,
  ai_explanation TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rec_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_rec_user_created (user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_activity (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  action_type VARCHAR(80) NOT NULL,
  summary VARCHAR(300) NOT NULL,
  scheme_code VARCHAR(60) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_activity_user_created (user_id, created_at)
) ENGINE=InnoDB;
