-- AlterTable
ALTER TABLE `Season` ADD COLUMN `pointsVisibility` ENUM('all', 'chase', 'hidden') NOT NULL DEFAULT 'all',
    ADD COLUMN `resultsDelivery` ENUM('app', 'in_person') NULL,
    ADD COLUMN `resultsOpenedAt` DATETIME(3) NULL,
    ADD COLUMN `resultsOpenedById` VARCHAR(191) NULL,
    ADD COLUMN `resultsPdfNonce` VARCHAR(36) NULL,
    ADD COLUMN `showAwardLeaders` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `showAwardPoints` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `showAwards` BOOLEAN NOT NULL DEFAULT false;
