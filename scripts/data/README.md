# Scripts de datos

Llevan a los datos que ya existen las reglas nuevas de grupos, temporadas y objetivo semanal.
Todos simulan por defecto, `--apply` escribe y `--revert <archivo>` lo deshace.

```bash
npx tsx scripts/data/assign-group-owners.ts                      # simula
npx tsx scripts/data/assign-group-owners.ts --apply              # escribe y dice qué archivo guardó
npx tsx scripts/data/assign-group-owners.ts --revert <archivo>   # lo deshace
npx tsx scripts/data/enroll-season-members.ts --snapshot                          # foto de la membresía: solo lee
npx tsx scripts/data/enroll-season-members.ts --revert --from-snapshot <archivo>  # vuelve a ella
```

- Contra una base que no es local, `--apply` y `--revert` piden además `--confirm-db <base>@<host>/<usuario>`, como salen de `DATABASE_URL`, sin puerto ni clave. Si falta o no coincide, el error muestra el valor exacto. Simular no lo pide.
- Local es solo: host `localhost`, `127.0.0.1` o `[::1]`, puerto 3306 o sin puerto, y base que empieza con `elbravo_`. Un túnel en otro puerto, o la base `elbravo`, pide confirmar.
- Un archivo para deshacer sirve solo en la base donde se generó: uno de la copia no se aplica a producción, ni al revés.
- Los archivos para deshacer quedan en `scripts/data/out/`, que git ignora: tienen datos de personas.
- `enroll-season-members` imprime una huella de lo que escribiría. `--apply --expect <huella>` no escribe nada si el plan cambió desde la simulación: si alguien entró, salió o entrenó, hay que mirarlo y aprobarlo de nuevo. En una base que no es local, sin `--expect` no escribe.
- `--revert` no toca a quien cambió después del `--apply` (salió, volvió a entrar o lo descalificaron) ni una temporada que ya terminó: los nombra y sigue. No ve a quien salió y volvió solo de la temporada con el código anterior, que no guarda la fecha: por eso va enseguida de publicarlo.
- `mark-touched-seasons` pide siempre `--before <fecha ISO>`: el momento del deploy, con zona (`2026-12-29T03:00:00Z`; un día solo es la medianoche UTC). Desde ahí el cron también cierra temporadas, y esas no se tocan. La simulación nombra las que marca y las que deja, con el motivo.
- El archivo se guarda antes de escribir. Correr dos veces no hace nada la segunda.

- `clear-new-notifications` no es parte de la publicación: solo se usa para volver a la app anterior, después de volver el código. Saca las notificaciones y preferencias de los tipos que esa app no conoce.

- `badge-ranks` es de después del rediseño y no depende de los demás. Se corre una vez, **después** de publicar las insignias por rango: carga las 34 y le pone a cada persona las que ya tendría, sin avisar. Reemplaza a la siembra: no hace falta `npm run seed`. Antes del deploy no: el código viejo avisaría de cada insignia nueva con el próximo entrenamiento. `--revert` vuelve al catálogo anterior y recalcula con él; El Profe se pierde y se rehace con las copias que queden.

## Orden

| | Antes del deploy, con la migración aplicada | Después del deploy |
|---|---|---|
| `mark-touched-seasons` | `--before <hora del deploy>`, y con `--apply` | solo si aparece una que un admin cerró entre medio, con el mismo `--before` |
| `assign-group-owners` | `--apply` | `--apply` |
| `seed-weekly-goals` | `--apply` | `--apply` |
| `enroll-season-members` | `--snapshot`, y simular: el dueño mira el antes y el después | simular otra vez y `--apply` |
| `add-new-categories` | solo simular | `--apply` |

La foto va antes del deploy, lo más cerca posible. Desde el deploy el alta es automática, y el archivo de `--apply` no la registra.
Para volver atrás: primero el código anterior, después los datos. Deshacer no recalcula: la tabla la rehace el código publicado, con el próximo entrenamiento.

## Por qué hay dos pasadas

Entre la primera y el deploy sigue corriendo el código viejo:

- Crea grupos sin dueño, y deja que el dueño salga o deje de ser admin.
- Crea cuentas sin historial de objetivo, y cambia el objetivo sin guardar desde cuándo.
- Suma gente a un grupo sin sumarla a la temporada, y deja salir solo de la temporada.
- En cada recálculo borra la tabla entera de la temporada: se perderían las filas "Se fue". Hasta entonces las mostraría como si compitieran.
- Ofrecería "Otra" sin pedir el nombre.

## La foto de "Se fue" es una reconstrucción

`enroll-season-members` calcula los puntos de quien se fue con los entrenamientos y las reglas **de hoy**, cortados en la fecha en que se fue. Si después esa persona editó o borró un entrenamiento, o un admin cambió las reglas, el número no es el que tenía ese día. No hay otro dato guardado para comparar.

## Qué se pierde al volver a la foto

`--revert --from-snapshot` borra las filas "Se fue" y "Descalificado", con sus líneas, porque el código anterior las mostraría compitiendo. No vuelven solas:

- **Quien se fue con el código nuevo** tenía guardados los puntos exactos de ese día. Si se publica de nuevo y se corre `--apply`, su fila vuelve como reconstrucción, con los límites de arriba.
- **Un descalificado** conserva la marca, pero no la fila. `--apply` la rehace sin puntos y con sus líneas reconstruidas: con ellas se le devuelven los puntos si alguien lo decide.
- Las temporadas que ya terminaron, estén cerradas o no, no se tocan. La salida las nombra.
