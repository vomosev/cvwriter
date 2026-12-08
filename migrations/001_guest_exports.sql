ALTER TABLE `cv_exports`
    MODIFY COLUMN `account_email` VARCHAR(255) NULL;

SET @guest_id_column_exists = (
    SELECT COUNT(*)
    FROM `information_schema`.`COLUMNS`
    WHERE `TABLE_SCHEMA` = DATABASE()
      AND `TABLE_NAME` = 'cv_exports'
      AND `COLUMN_NAME` = 'guest_id'
);

SET @add_guest_id_column = IF(
    @guest_id_column_exists = 0,
    'ALTER TABLE `cv_exports` ADD COLUMN `guest_id` VARCHAR(255) NULL',
    'SELECT NULL WHERE FALSE'
);

PREPARE add_guest_id_column_statement FROM @add_guest_id_column;
EXECUTE add_guest_id_column_statement;
DEALLOCATE PREPARE add_guest_id_column_statement;

SET @guest_id_index_exists = (
    SELECT COUNT(*)
    FROM `information_schema`.`STATISTICS`
    WHERE `TABLE_SCHEMA` = DATABASE()
      AND `TABLE_NAME` = 'cv_exports'
      AND `COLUMN_NAME` = 'guest_id'
      AND `SEQ_IN_INDEX` = 1
);

SET @add_guest_id_index = IF(
    @guest_id_index_exists = 0,
    'CREATE INDEX `idx_cv_exports_guest_id` ON `cv_exports` (`guest_id`)',
    'SELECT NULL WHERE FALSE'
);

PREPARE add_guest_id_index_statement FROM @add_guest_id_index;
EXECUTE add_guest_id_index_statement;
DEALLOCATE PREPARE add_guest_id_index_statement;