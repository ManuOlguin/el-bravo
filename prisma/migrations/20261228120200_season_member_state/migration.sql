-- AlterTable
ALTER TABLE `SeasonMember` ADD COLUMN `disqualifiedAt` DATETIME(3) NULL,
    ADD COLUMN `disqualifiedById` VARCHAR(191) NULL,
    ADD COLUMN `disqualifiedReason` VARCHAR(160) NULL;

-- AlterTable
ALTER TABLE `SeasonStanding` ADD COLUMN `state` ENUM('active', 'left', 'disqualified') NOT NULL DEFAULT 'active';
