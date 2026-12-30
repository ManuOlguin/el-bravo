-- Los valores nuevos van al final del ENUM: así MySQL/TiDB no reescriben la tabla.
-- Escrita a mano: `prisma migrate diff` propone borrar y recrear la clave primaria de
-- `NotificationPreference`, que no hace falta y que TiDB puede rechazar.
-- AlterTable
ALTER TABLE `Notification` MODIFY `type` ENUM('first_workout_of_week', 'weekly_goal_met', 'streak_milestone', 'badge_level_up', 'rank_overtaken', 'season_started', 'season_results_published', 'new_follower', 'member_joined', 'weekly_digest', 'friend_workout', 'reaction_received', 'exercise_promoted', 'season_rules_changed', 'season_closed_early', 'group_owner_changed', 'season_results_pending', 'week_last_day', 'season_days_left', 'rival_close') NOT NULL;

-- AlterTable
ALTER TABLE `NotificationPreference` MODIFY `type` ENUM('first_workout_of_week', 'weekly_goal_met', 'streak_milestone', 'badge_level_up', 'rank_overtaken', 'season_started', 'season_results_published', 'new_follower', 'member_joined', 'weekly_digest', 'friend_workout', 'reaction_received', 'exercise_promoted', 'season_rules_changed', 'season_closed_early', 'group_owner_changed', 'season_results_pending', 'week_last_day', 'season_days_left', 'rival_close') NOT NULL;
