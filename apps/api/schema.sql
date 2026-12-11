CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY users_email (email)
);

CREATE TABLE IF NOT EXISTS documents (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  active_version_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY documents_owner (id, user_id),
  KEY documents_user (user_id),
  CONSTRAINT documents_user_fk FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_versions (
  id CHAR(36) PRIMARY KEY,
  document_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  status ENUM('processing', 'ready', 'failed') NOT NULL DEFAULT 'processing',
  error VARCHAR(500) NULL,
  page_count INT NULL,
  file_name VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY versions_owner (id, document_id, user_id),
  KEY versions_document (document_id, user_id),
  CONSTRAINT versions_document_fk FOREIGN KEY (document_id, user_id)
    REFERENCES documents (id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chunks (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id CHAR(36) NOT NULL,
  document_id CHAR(36) NOT NULL,
  version_id CHAR(36) NOT NULL,
  page INT NOT NULL,
  content TEXT NOT NULL,
  embedding VECTOR(768) NOT NULL,
  KEY chunks_search (user_id, version_id),
  KEY chunks_version (version_id, document_id, user_id),
  CONSTRAINT chunks_version_fk FOREIGN KEY (version_id, document_id, user_id)
    REFERENCES document_versions (id, document_id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_pages (
  version_id CHAR(36) NOT NULL,
  document_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  page INT NOT NULL,
  content MEDIUMTEXT NOT NULL,
  PRIMARY KEY (version_id, page),
  KEY pages_version (version_id, document_id, user_id),
  CONSTRAINT pages_version_fk FOREIGN KEY (version_id, document_id, user_id)
    REFERENCES document_versions (id, document_id, user_id) ON DELETE CASCADE
);

ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS file_name VARCHAR(255) NULL;
