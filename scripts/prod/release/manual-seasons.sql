-- Temporadas a mano sin publicar: qué les pasa con el código nuevo
SELECT g.name grupo, s.name temporada, s.endDate termina, s.finalizedAt cerrada,
  CASE
    WHEN s.finalizedAt IS NOT NULL THEN 'la marca el script: no se publica sola'
    WHEN s.endDate < CURRENT_DATE THEN 'se cierra la primera madrugada'
    ELSE 'se cierra al terminar'
  END que_pasa,
  CASE
    WHEN s.finalizedAt IS NOT NULL THEN NULL
    WHEN s.endDate < CURRENT_DATE THEN DATE_ADD(CURRENT_DATE, INTERVAL 8 DAY)
    ELSE DATE_ADD(s.endDate, INTERVAL 8 DAY)
  END se_publica_sola_cerca_del
FROM Season s JOIN `Group` g ON g.id = s.groupId
WHERE s.resultsReveal = 'manual' AND s.resultsPublishedAt IS NULL ORDER BY s.endDate;
