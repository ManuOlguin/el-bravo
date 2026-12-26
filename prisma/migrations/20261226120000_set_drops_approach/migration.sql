-- `approach` va al final del ENUM: así MySQL/TiDB no reescriben la tabla.
-- AlterTable
ALTER TABLE `RoutineSet` ADD COLUMN `targetDrops` JSON NULL,
    MODIFY `kind` ENUM('warmup', 'normal', 'drop', 'failure', 'approach') NOT NULL DEFAULT 'normal';

-- AlterTable
ALTER TABLE `ActivitySet` ADD COLUMN `drops` JSON NULL,
    MODIFY `kind` ENUM('warmup', 'normal', 'drop', 'failure', 'approach') NOT NULL DEFAULT 'normal';
