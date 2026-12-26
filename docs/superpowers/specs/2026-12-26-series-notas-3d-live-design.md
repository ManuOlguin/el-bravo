# Series, notas, historial, ejercicios en 3D y notificación viva — diseño

**Fecha:** 2026-12-26 · **Estado:** aprobado por el dueño en el chat (diseño y decisiones de abajo).
**Planes:** `docs/superpowers/plans/2026-12-26-series-notas-3d-live/`

## Pedido

1. Dropset: cargar pesos y repeticiones de cada bajada, al entrenar y al armar la rutina.
2. Tipo de serie "aproximación".
3. Una nota por ejercicio por cada vez que se entrena la rutina, con un iconito que abre el registro. Las notas base de la rutina siguen existiendo aparte.
4. Historial por serie (peso, reps o segundos) con un botoncito, propio de cada serie de cada rutina. "Anterior" se mantiene.
5. Notificación fija que se actualiza durante el entrenamiento (Live Activities / Live Updates).
6. Mostrar cómo se hacen los ejercicios con <https://github.com/cihataykas/talktofit-3d-exercises>.

## Decisiones del dueño

- Notificación viva: **app Android nativa** (no web, no iPhone por ahora).
- Notas por entrenamiento: **a cada ejercicio** (no a la rutina entera).

## Fase 1 — Series

- Un dropset es **una serie** con una lista de bajadas. El primer escalón son los campos de siempre (`reps`, `durationSeconds`, `weightKg`); las bajadas van en una columna JSON: `ActivitySet.drops` y `RoutineSet.targetDrops`. Cada bajada: `{ reps, durationSeconds, weightKg }`. Máximo 8.
- Por qué JSON y no una tabla: las bajadas nunca se consultan solas, siempre viajan con su serie, y todos los cálculos ya se hacen en TypeScript.
- El dropset cuenta como **1 serie** en los conteos; todas sus bajadas suman al volumen (perfil, estadísticas, premio "Mueve Montañas", resumen). El récord de peso sale del primer escalón.
- Las bajadas solo se guardan si el tipo es `drop`. Cambiar el tipo tocando la etiqueta no las borra del borrador (se recorre toda la lista de tipos al tocar).
- Dropsets existentes: `drops` = NULL, se ven como hoy.
- `SetKind` suma `approach` ("Aproximación", letra **A**). Orden al tocar: Normal → Calentamiento → Aproximación → Drop set → Al fallo.
- Formato de texto: prefijo `A` y bajadas con ` > `: `D 8 @ 80 kg > 6 @ 60 kg > 10 @ 40 kg`. También se acepta `→`.
- Importar con IA: distingue `approach` de `warmup` y devuelve `drops`.

## Fase 2 — Notas e historial

- **Identidad estable.** Hoy `updateRoutine` borra y recrea ejercicios y series con ids nuevos. Pasa a recrearlos **con el mismo id** cuando el cliente lo manda, pertenece a esa rutina y el ejercicio no cambió. Cambiar el ejercicio = id nuevo = historial de cero.
- `ActivityExercise.routineExerciseId` y `ActivitySet.routineSetId`: columnas con índice y **sin clave foránea**. Con FK `SET NULL`, el borrar-y-recrear cortaría los enlaces. Un id colgado (serie borrada de la rutina) es inofensivo: nadie lo consulta.
- El servidor valida los enlaces al guardar: solo ids de la rutina del entrenamiento, y del mismo ejercicio; el resto queda en NULL.
- **Entrenamientos viejos:** la migración los enlaza por ejercicio (la k-ésima aparición con la k-ésima) y posición de la serie. Es aproximado si la rutina cambió.
- **Notas:** `ActivityExercise.notes` pasa a ser solo la nota de ese día. Al entrenar, la nota base se muestra en lectura y no se copia. En el registro se omiten las notas viejas iguales a la nota base actual (son copias).
- "Actualizar la rutina con este entrenamiento" conserva las notas base y los ids.
- **Dónde se ven:** en la rutina (solo el dueño), cada serie abre su historial y cada ejercicio con notas muestra el iconito. Al entrenar, la celda "Anterior" lleva un reloj y abre el historial; el encabezado del ejercicio tiene el iconito de notas, con la última nota como recordatorio.
- **Privacidad:** notas e historial solo los ve su dueño. Copiar una rutina crea ids nuevos: la copia empieza sin historial.
- Límite conocido: una serie agregada durante el entrenamiento no tiene historial hasta que la rutina se actualice y se vuelva a entrenar.

## Fase 3 — Ejercicios en 3D

- Datos fijados al commit `f28f0b3bc43bdb826dd366a48aceba1b00261d20` y copiados a R2 bajo `exercises-3d/f28f0b3/`. Reproductor web copiado a `src/vendor/exercise-player/` (MIT) y `three` como dependencia, cargados solo al abrir el modelo.
- 75 de los 78 ejercicios oficiales tienen equivalente. Sin 3D: Ab Wheel, Estiramiento de Isquios, Estiramiento de Cuádriceps.
- Botón "Ver en 3D" en la hoja "¿Cómo se hace?": girar, pausa, cámara lenta, cuerpo de hombre o mujer (se recuerda en el dispositivo), músculos resaltados.
- Página `/licenses` con las licencias MIT de TalktoFit 3D y gym3d (la segunda exige acompañar los archivos).
- Afuera: errores comunes (están en inglés), ejercicios de usuarios.

## Fase 4 — App Android con notificación viva

- Reutiliza la Task 1 de `2026-10-31-el-bravo-v2/W4-app-movil.md` (Capacitor en modo remoto). No necesita Firebase: la notificación es local. Push nativo y widget siguen en W4.
- Un servicio en primer plano muestra ejercicio, serie, progreso y descanso. La cuenta regresiva la dibuja Android (cronómetro del sistema), así que avanza aunque la página esté congelada.
- Android 16+: formato destacado (Live Update). Antes: notificación fija común.
- Tocarla abre el entrenamiento. Sin botones de acción en esta versión.
- iPhone: afuera.

## Orden y publicación

1 → 2 → 3 → 4. Cada fase se publica sola y con OK del dueño. Las fases 1 y 2 migran la base de producción antes del push.
