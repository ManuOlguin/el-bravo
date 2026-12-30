-- CreateTable
CREATE TABLE `UserWeeklyGoal` (
    `userId` VARCHAR(191) NOT NULL,
    `effectiveFrom` CHAR(10) NOT NULL,
    `goal` INTEGER NOT NULL,

    PRIMARY KEY (`userId`, `effectiveFrom`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `UserWeeklyGoal` ADD CONSTRAINT `UserWeeklyGoal_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
