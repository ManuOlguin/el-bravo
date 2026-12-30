-- AlterTable
ALTER TABLE `Group` ADD COLUMN `membersCanInvite` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `ownerId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Group_ownerId_idx` ON `Group`(`ownerId`);

-- AddForeignKey
ALTER TABLE `Group` ADD CONSTRAINT `Group_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
