-- AlterTable
ALTER TABLE `Exercise` ADD COLUMN `curationIgnoredUsers` INTEGER NULL,
    ADD COLUMN `curationStatus` ENUM('pending', 'ignored') NOT NULL DEFAULT 'pending';

-- AlterTable
ALTER TABLE `Notification` MODIFY `type` ENUM('first_workout_of_week', 'weekly_goal_met', 'streak_milestone', 'badge_level_up', 'rank_overtaken', 'season_started', 'season_results_published', 'new_follower', 'member_joined', 'weekly_digest', 'friend_workout', 'reaction_received', 'exercise_promoted') NOT NULL;

-- AlterTable
ALTER TABLE `NotificationPreference` MODIFY `type` ENUM('first_workout_of_week', 'weekly_goal_met', 'streak_milestone', 'badge_level_up', 'rank_overtaken', 'season_started', 'season_results_published', 'new_follower', 'member_joined', 'weekly_digest', 'friend_workout', 'reaction_received', 'exercise_promoted') NOT NULL;

-- CreateTable
CREATE TABLE `ExerciseCurationSuggestion` (
    `id` VARCHAR(191) NOT NULL,
    `groupKey` VARCHAR(100) NOT NULL,
    `groupHash` CHAR(64) NOT NULL,
    `decision` ENUM('promote', 'alias_of', 'skip') NOT NULL,
    `payload` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ExerciseCurationSuggestion_groupKey_key`(`groupKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
