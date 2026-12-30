-- 1. Anotados en temporadas abiertas de un grupo donde ya no están. El código los resuelve; esto dice cuántos son.
SELECT COUNT(*) AS inscripciones, COUNT(DISTINCT sm.userId) AS personas
FROM SeasonMember sm
JOIN Season s ON s.id = sm.seasonId
LEFT JOIN GroupMember gm ON gm.groupId = s.groupId AND gm.userId = sm.userId AND gm.leftAt IS NULL AND gm.status = 'accepted'
WHERE s.finalizedAt IS NULL AND sm.leftAt IS NULL AND gm.userId IS NULL;

-- 2. Fotos fuera de la carpeta de su dueño: al borrar la cuenta o el grupo, el archivo quedaría.
SELECT 'personas' AS que, COUNT(*) AS cuantas FROM User WHERE photoUrl IS NOT NULL AND photoUrl NOT LIKE CONCAT('%/avatars/', id, '/%')
UNION ALL
SELECT 'grupos', COUNT(*) FROM `Group` WHERE photoUrl IS NOT NULL AND photoUrl NOT LIKE CONCAT('%/groups/', id, '/%');
