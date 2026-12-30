-- AlterTable
ALTER TABLE `User` ADD COLUMN `deletedAt` DATETIME(3) NULL,
    ADD COLUMN `timezoneSource` VARCHAR(8) NULL;

-- CreateTable
CREATE TABLE `ProblemReport` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `text` TEXT NOT NULL,
    `route` VARCHAR(512) NOT NULL,
    `appVersion` VARCHAR(40) NOT NULL,
    `userAgent` VARCHAR(512) NOT NULL,
    `mediaKey` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `readAt` DATETIME(3) NULL,

    INDEX `ProblemReport_userId_idx`(`userId`),
    INDEX `ProblemReport_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ProblemReport` ADD CONSTRAINT `ProblemReport_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
