-- AlterTable
ALTER TABLE `ActivityExercise` ADD COLUMN `routineExerciseId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ActivitySet` ADD COLUMN `routineSetId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `ActivityExercise_routineExerciseId_idx` ON `ActivityExercise`(`routineExerciseId`);

-- CreateIndex
CREATE INDEX `ActivitySet_routineSetId_idx` ON `ActivitySet`(`routineSetId`);

-- Backfill
-- Entrenamientos anteriores. Solo completa lo que está vacío: se puede repetir.
-- La k-ésima vez que aparece un ejercicio en el entrenamiento ↔ la k-ésima en su rutina.
UPDATE `ActivityExercise` t
JOIN (
  SELECT x.id AS activityExerciseId, y.id AS routineExerciseId
  FROM (
    SELECT ae.id, a.routineId, ae.exerciseId, ROW_NUMBER() OVER (PARTITION BY ae.activityId, ae.exerciseId ORDER BY ae.position) AS k
    FROM `ActivityExercise` ae JOIN `Activity` a ON a.id = ae.activityId
    WHERE a.routineId IS NOT NULL
  ) x
  JOIN (
    SELECT re.id, re.routineId, re.exerciseId, ROW_NUMBER() OVER (PARTITION BY re.routineId, re.exerciseId ORDER BY re.position) AS k
    FROM `RoutineExercise` re
  ) y ON y.routineId = x.routineId AND y.exerciseId = x.exerciseId AND y.k = x.k
) m ON m.activityExerciseId = t.id
SET t.routineExerciseId = m.routineExerciseId
WHERE t.routineExerciseId IS NULL;

-- Misma posición dentro del ejercicio.
UPDATE `ActivitySet` s
JOIN `ActivityExercise` ae ON ae.id = s.activityExerciseId
JOIN `RoutineSet` rs ON rs.routineExerciseId = ae.routineExerciseId AND rs.position = s.position
SET s.routineSetId = rs.id
WHERE s.routineSetId IS NULL;
