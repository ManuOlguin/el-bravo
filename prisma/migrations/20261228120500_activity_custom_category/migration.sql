-- AlterTable
ALTER TABLE `Activity` ADD COLUMN `customCategoryName` VARCHAR(40) NULL;

-- Fútbol y "Otra". Nacen apagadas: el código que ya está publicado las mostraría sin pedir el nombre.
-- Las prende `scripts/data/add-new-categories.ts --apply`, después del deploy, y las suma a las temporadas que corresponde.
INSERT INTO `ActivityCategory` (`id`, `slug`, `name`, `sortOrder`, `isActive`, `usesExercises`, `createdAt`, `updatedAt`)
VALUES
  (CONCAT('mig', SUBSTRING(MD5('football'), 1, 22)), 'football', 'Fútbol', 20, false, false, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (CONCAT('mig', SUBSTRING(MD5('other'), 1, 22)), 'other', 'Otra', 21, false, false, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3))
ON DUPLICATE KEY UPDATE `slug` = VALUES(`slug`);
