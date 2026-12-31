-- Superseries: solo suma columnas que admiten NULL. Una por sentencia, sin índices ni datos que completar.
ALTER TABLE `RoutineExercise` ADD COLUMN `supersetGroup` INTEGER NULL;
ALTER TABLE `RoutineExercise` ADD COLUMN `supersetRestSeconds` INTEGER NULL;
ALTER TABLE `ActivityExercise` ADD COLUMN `supersetGroup` INTEGER NULL;
