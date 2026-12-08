CREATE TABLE IF NOT EXISTS `paygizmologins` (
  `ID` int(11) NOT NULL AUTO_INCREMENT,
  `EMAILADDRESS` varchar(200) NOT NULL DEFAULT '',
  `PASSWORD_HASH` varchar(200) DEFAULT '',
  `ADDRESS` longtext,
  `TENANT` varchar(200) DEFAULT 'gridironjobs.com',
  `FULLNAME` varchar(200) DEFAULT '',
  `CURRENCY` varchar(200) DEFAULT '',
  `COUNTRY` varchar(200) DEFAULT '',
  `SESSIONCOOKIE` varchar(200) DEFAULT '',
  `LOGINSOURCE` varchar(200) DEFAULT '',
  `KYC` varchar(200) DEFAULT '',
  `ACCOUNTNAME` varchar(200) DEFAULT '',
  `ACCOUNTNUMBER` varchar(200) DEFAULT '',
  `SORTCODEBANKCODE` varchar(200) DEFAULT '',
  `SWIFT` varchar(200) DEFAULT '',
  `BANKCOUNTRY` varchar(200) DEFAULT '',
  `BANKNAME` varchar(200) DEFAULT '',
  `IBAN` varchar(200) DEFAULT '',
  `BANKADDRESS` varchar(200) DEFAULT '',
  `DESCRIPTION` varchar(200) DEFAULT '',
  `WEBSESSION` varchar(200) DEFAULT '',
  `EPOCH` varchar(200) DEFAULT '',
  `UUID` varchar(200) DEFAULT '',
  `REFERREDBY` varchar(200) DEFAULT '',
  `JOBCATEGORY` varchar(200) DEFAULT '',
  `DATECREATED` varchar(200) DEFAULT '',
  `LASTLOGIN` varchar(200) DEFAULT '',
  `POSITION` varchar(200) DEFAULT '',
  `YEARSEXPERIENCE` varchar(200) DEFAULT '',
  `LINKEDINID` varchar(200) DEFAULT '',
  `WALLETID` varchar(200) DEFAULT '',
  `PAYMENTLINKS` varchar(200) DEFAULT '',
  `DISTROLINKS` varchar(200) DEFAULT '',
  `PLATFORMS` varchar(200) DEFAULT '',
  `ROLE` varchar(200) DEFAULT '',
  `SKILLS` longtext,
  `LASTEMAIL` varchar(200) DEFAULT '',
  `managername` varchar(255) DEFAULT '',
  `companyname` varchar(255) DEFAULT '',
  `SUBSCRIPTION` varchar(200) DEFAULT '',
  `SUBSCRIPTIONID` varchar(200) DEFAULT '',
  `CUSTOMERID` varchar(200) DEFAULT '',
  `EXPIRINGON` varchar(200) DEFAULT '',
  `COURSE_ORDER` text,
  `PHONENUMBER` varchar(200) DEFAULT NULL,
  `CREATED_AT` datetime DEFAULT CURRENT_TIMESTAMP,
  `UPDATED_AT` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`EMAILADDRESS`),
  UNIQUE KEY `ID` (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=45003 DEFAULT CHARSET=utf8;

CREATE TABLE IF NOT EXISTS `cv_sessions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `csrf_token` varchar(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `account_email` varchar(200) DEFAULT NULL,
  `guest_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `session_type` enum('guest','authenticated') NOT NULL DEFAULT 'guest',
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(500) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `last_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cv_sessions_token_hash` (`token_hash`),
  KEY `idx_cv_sessions_account_email` (`account_email`),
  KEY `idx_cv_sessions_guest_id` (`guest_id`),
  KEY `idx_cv_sessions_expires_at` (`expires_at`),
  KEY `idx_cv_sessions_account_expiry` (`account_email`,`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cv_documents` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `owner_email` varchar(200) DEFAULT NULL,
  `owner_session_id` bigint unsigned DEFAULT NULL,
  `owner_guest_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `title` varchar(255) NOT NULL DEFAULT 'Untitled CV',
  `target_role` varchar(255) NOT NULL DEFAULT '',
  `status` enum('draft','complete','archived') NOT NULL DEFAULT 'draft',
  `content` json NOT NULL,
  `current_version` int unsigned NOT NULL DEFAULT 1,
  `source_type` enum('manual','imported','duplicated') NOT NULL DEFAULT 'manual',
  `guest_expires_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cv_documents_uuid` (`uuid`),
  KEY `idx_cv_documents_owner_email` (`owner_email`),
  KEY `idx_cv_documents_owner_session_id` (`owner_session_id`),
  KEY `idx_cv_documents_owner_guest_id` (`owner_guest_id`),
  KEY `idx_cv_documents_owner_updated` (`owner_email`,`updated_at`),
  KEY `idx_cv_documents_guest_updated` (`owner_guest_id`,`updated_at`),
  KEY `idx_cv_documents_status` (`status`),
  KEY `idx_cv_documents_guest_expiry` (`guest_expires_at`),
  KEY `idx_cv_documents_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_cv_documents_owner_session`
    FOREIGN KEY (`owner_session_id`) REFERENCES `cv_sessions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cv_versions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `document_id` bigint unsigned NOT NULL,
  `version_number` int unsigned NOT NULL,
  `title` varchar(255) NOT NULL DEFAULT 'Untitled CV',
  `target_role` varchar(255) NOT NULL DEFAULT '',
  `content` json NOT NULL,
  `change_summary` varchar(500) DEFAULT NULL,
  `created_by_email` varchar(200) DEFAULT NULL,
  `created_by_session_id` bigint unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cv_versions_document_version` (`document_id`,`version_number`),
  KEY `idx_cv_versions_document_created` (`document_id`,`created_at`),
  KEY `idx_cv_versions_created_by_email` (`created_by_email`),
  KEY `idx_cv_versions_created_by_session` (`created_by_session_id`),
  CONSTRAINT `fk_cv_versions_document`
    FOREIGN KEY (`document_id`) REFERENCES `cv_documents` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_cv_versions_session`
    FOREIGN KEY (`created_by_session_id`) REFERENCES `cv_sessions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cv_imports` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `document_id` bigint unsigned NOT NULL,
  `account_email` varchar(200) DEFAULT NULL,
  `session_id` bigint unsigned DEFAULT NULL,
  `original_filename` varchar(255) NOT NULL,
  `file_extension` varchar(16) NOT NULL,
  `mime_type` varchar(150) NOT NULL,
  `file_size_bytes` bigint unsigned NOT NULL,
  `file_sha256` char(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `extracted_character_count` int unsigned NOT NULL DEFAULT 0,
  `warnings` json DEFAULT NULL,
  `metadata` json DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cv_imports_document_id` (`document_id`),
  KEY `idx_cv_imports_account_email` (`account_email`),
  KEY `idx_cv_imports_session_id` (`session_id`),
  KEY `idx_cv_imports_created_at` (`created_at`),
  KEY `idx_cv_imports_file_sha256` (`file_sha256`),
  CONSTRAINT `fk_cv_imports_document`
    FOREIGN KEY (`document_id`) REFERENCES `cv_documents` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_cv_imports_session`
    FOREIGN KEY (`session_id`) REFERENCES `cv_sessions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cv_exports` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `document_id` bigint unsigned NOT NULL,
  `version_id` bigint unsigned DEFAULT NULL,
  `account_email` varchar(200) DEFAULT NULL,
  `guest_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `session_id` bigint unsigned DEFAULT NULL,
  `format` enum('pdf','docx','txt','json') NOT NULL,
  `filename` varchar(255) NOT NULL,
  `content_type` varchar(150) NOT NULL,
  `file_size_bytes` bigint unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cv_exports_document_id` (`document_id`),
  KEY `idx_cv_exports_version_id` (`version_id`),
  KEY `idx_cv_exports_account_email` (`account_email`),
  KEY `idx_cv_exports_guest_id` (`guest_id`),
  KEY `idx_cv_exports_session_id` (`session_id`),
  KEY `idx_cv_exports_created_at` (`created_at`),
  KEY `idx_cv_exports_account_created` (`account_email`,`created_at`),
  CONSTRAINT `fk_cv_exports_document`
    FOREIGN KEY (`document_id`) REFERENCES `cv_documents` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_cv_exports_version`
    FOREIGN KEY (`version_id`) REFERENCES `cv_versions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_cv_exports_session`
    FOREIGN KEY (`session_id`) REFERENCES `cv_sessions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
