-- 1. Temporadas sin cerrar, y cuáles ya terminaron
SELECT g.name grupo, s.name temporada, s.startDate, s.endDate, s.resultsReveal,
       (s.endDate < CURRENT_DATE) termino,
       (SELECT COUNT(*) FROM SeasonMember m WHERE m.seasonId = s.id AND m.leftAt IS NULL) compiten
FROM Season s JOIN `Group` g ON g.id = s.groupId WHERE s.finalizedAt IS NULL ORDER BY s.endDate;

-- 2. Temporadas que dan puntos por esfuerzo
SELECT g.name grupo, s.name temporada, s.finalizedAt IS NULL abierta, a.awardType, a.bonusPoints
FROM SeasonAward a JOIN Season s ON s.id = a.seasonId JOIN `Group` g ON g.id = s.groupId
WHERE a.bonusPoints > 0 AND a.awardType IN ('legs','arms','core','chest','back','shoulders','volume');

-- 3. Grupos cuyo creador ya no es admin vigente
SELECT g.name grupo, u.name creador, m.role, m.status, m.leftAt
FROM `Group` g LEFT JOIN `User` u ON u.id = g.createdBy
LEFT JOIN GroupMember m ON m.groupId = g.id AND m.userId = g.createdBy
WHERE m.id IS NULL OR m.leftAt IS NOT NULL OR m.status <> 'accepted' OR m.role <> 'admin';

-- 4. Salieron de una temporada abierta y siguen en el grupo
SELECT g.name grupo, s.name temporada, u.name persona, sm.leftAt
FROM SeasonMember sm JOIN Season s ON s.id = sm.seasonId AND s.finalizedAt IS NULL
JOIN `Group` g ON g.id = s.groupId JOIN `User` u ON u.id = sm.userId
JOIN GroupMember gm ON gm.groupId = g.id AND gm.userId = sm.userId AND gm.status = 'accepted' AND gm.leftAt IS NULL
WHERE sm.leftAt IS NOT NULL;

-- 5. Están en el grupo y nunca entraron a la temporada abierta
SELECT g.name grupo, s.name temporada, u.name persona
FROM Season s JOIN `Group` g ON g.id = s.groupId
JOIN GroupMember gm ON gm.groupId = g.id AND gm.status = 'accepted' AND gm.leftAt IS NULL
JOIN `User` u ON u.id = gm.userId
LEFT JOIN SeasonMember sm ON sm.seasonId = s.id AND sm.userId = gm.userId
WHERE s.finalizedAt IS NULL AND sm.id IS NULL;

-- 6. Personas con dos entrenamientos en un mismo día en los últimos 60 días (les cambia la semana)
SELECT COUNT(DISTINCT userId) personas FROM (
  SELECT userId, DATE(DATE_SUB(startedAt, INTERVAL 3 HOUR)) dia FROM Activity
  WHERE startedAt > DATE_SUB(NOW(), INTERVAL 60 DAY) GROUP BY userId, dia HAVING COUNT(*) > 1
) x;
