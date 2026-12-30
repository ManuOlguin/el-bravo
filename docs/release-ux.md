# Publicación del rediseño: bitácora

Hora, resultado y quién dio el OK de cada paso. El repositorio es público: acá no van emails, claves, direcciones de la base ni nombres de personas, grupos o temporadas.

## Ensayo

Horas en UTC.

- **29-dic, 20:13.** Copia de seguridad de producción con `backup.sh`, corrida por el dueño: 33 tablas, modo `instantanea`. El primer intento falló: `mysqldump --single-transaction` contra TiDB Cloud da `SAVEPOINT sp does not exist (1305)`; `backup.sh` ahora lee desde `tidb_snapshot`.
- **29-dic, ~23:00.** Restaurada en MySQL local en menos de un segundo. `before.sql`, `manual-seasons.sql` y `account-checks.sql`: todo en cero. Las ocho migraciones y los cinco scripts de datos, sin errores; `prisma migrate diff` sin diferencias.
- **30-dic, 05:05.** Lo mismo en una rama de TiDB (`8.0.11-TiDB-v8.5.3-serverless`). La rama tiene su propio usuario, así que `with-db.sh preview` la distingue de producción. `migrate deploy`: ocho migraciones en 16,5 s. `migrate diff`: sin diferencias.
  - El `MODIFY` del enum de notificaciones conservó la clave primaria `(userId, type)`.
  - La clave foránea del dueño del grupo se cumple: un dueño que no existe da error.
  - Las dos categorías nuevas entraron una vez cada una, apagadas.
  - Los siete tipos de notificación nuevos y los tres estados de un puesto se escriben y se leen.
  - Scripts de datos con `--apply --confirm-db`: mismo resultado que en la copia local.
- **30-dic, 05:25.** Controles sobre la rama de integración con las herramientas fusionadas: 1809 unitarias, 900 de integración, build y 240 de pantalla (11 salteadas).
- **No se ensayó:** restaurar la copia sobre TiDB, la app vieja contra la base migrada, la vuelta atrás ni la vista previa en Vercel.

## El día

## Después
