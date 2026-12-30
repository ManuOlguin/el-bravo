# Evolución de producto y UX/UI de El Bravo — diseño

28-dic-2026. Dirección acordada con Manu después de dos entrevistas. Todo el respaldo está en `docs/superpowers/research/2026-12-26-evolucion-ux-ui/` (en adelante `INV/`). El prototipo se ve con `npx next dev -p 3060` en `http://localhost:3060/dev/proto/bravo` (pantallas principales) y `/dev/proto/bravo/funciones` (todas las funciones, por área).

Este documento dice qué se construye. No es un plan de tareas: el plan por olas se escribe cuando Manu apruebe, en `docs/superpowers/plans/`.

## 1. Pedido

Que la app se entienda y se disfrute mucho más en el celular. Hoy "uno se pierde: no queda claro dónde estás, cómo volver ni dónde está cada cosa". Sin rediseño genérico de app de fitness. Un solo cambio grande, sin apuro, pensado primero para el teléfono.

Los dos ejes del producto: mejorar uno mismo y competir con amigos. La competencia entre amigos que se conocen es lo que distingue a El Bravo.

## 2. Decisiones del dueño

| Tema | Decisión | Dónde quedó dicha |
|---|---|---|
| Estructura | La Home de hoy, mejorada. Barra: Inicio, Grupos, (+) Registrar, Stats, Perfil | `INV/entrevistas/01b` |
| Inicio | Rutinas primero, para empezar a entrenar. Después la semana, las temporadas y la actividad. Versión del afiche grande: menos datos, más orden | `01b` |
| Identidad | "Juego": gris oscuro, lima de marca, un color por tipo de contenido, teclas con canto, Mona Sans | `01b` |
| Modo | Solo oscuro. Un solo diseño: el tema "leo" se retira | `01b` |
| Marca | Símbolo: la b minúscula que también es alguien levantando un brazo. Logotipo: "El Bravo" con el símbolo en lugar de la B, nombre en blanco y la b en lima. Los dos, provisionales | `01b` |
| Portadas | Las figuras de trazo gordo, suavizadas. Piernas es la zancada. En Inicio se ve un pedazo de la figura | `01b` |
| Festejo | Paso a paso, una pantalla por cada cosa que cambió el entrenamiento. Termina en "Ver resumen" | `01b`, `02b` D6 |
| Reacciones | Sin reacciones: dos sugerencias y un "+". La sugerencia es la misma tecla de una reacción, sin número. Con reacciones: las que hay y un "+" | `02b` D1, `03-respuestas-confirmacion` A1 |
| Entrega de premios | De a uno, cada premio con su dibujo, y después el podio. O un PDF para entregar en persona | `02b` D2, R5 |
| Reglas | Ver sección 7 | `02b` |
| Funciones | Vuelven casi todas. Nueve cambian de forma y diez se sacan. Ver sección 6 | `02b`, parte 3 |

Decisiones de producto que siguen en pie: seguir sin solicitudes, cinco reacciones (💪 🔥 👏 😂 🫡), sin estado "pendiente", todo en español rioplatense, camino web → PWA → app Android con Capacitor.

**Una decisión vigente cambió.** "Los puntos miden constancia y tiempo, nunca esfuerzo" pasa a ser el valor por defecto: el admin de una temporada puede darles puntos a los premios por series o kilos, a sabiendas (R2).

## 3. Visión y principios

**Abrís y entrenás sin pensar; al terminar, te enterás qué cambió con tus amigos.** Antes y durante el entrenamiento manda la rutina. Al terminar manda el grupo.

| Principio | Se viola si… |
|---|---|
| 1. En el gimnasio, primero la rutina | Empezar la rutina habitual lleva más de dos toques o hay que buscarla |
| 2. El esfuerzo termina en el grupo | Alguien guarda un entrenamiento y no puede decir qué cambió con sus amigos |
| 3. Todo punto se puede explicar | Dos pantallas dan números distintos para lo mismo |
| 4. Siempre hay contra quién ganar, aunque sea contra uno mismo | Quien va último cumple su semana y no ve ningún avance propio |
| 5. Se motiva, no se humilla | Un mensaje sobre alguien que afloja no se lo diría un amigo en la cara |
| 6. Cada pantalla contesta una pregunta | El mismo dato aparece en dos lugares |
| 7. Se enseña haciendo | Hay que leer antes de poder actuar |
| 8. Siempre sabés dónde estás y cómo volver | La flecha y el atrás del teléfono llevan a lugares distintos |
| 9. Nada se pierde sin avisar | Salir, volver o tocar un botón borra trabajo sin preguntar |
| 10. Lo que funciona y gusta se mejora, no se reemplaza | Un flujo de producción cambia sin que el dueño lo haya visto |

El 10 lo agregó la primera reacción de Manu a los prototipos.

## 4. Diagnóstico, por prioridad

Completo en `INV/03-diagnostico.md`. Lo que este diseño resuelve, en orden:

1. **Se pierde trabajo sin avisar** (bloqueante). Salir del editor de rutina descarta los cambios. "Actualizar la rutina con estos pesos" borra de la rutina lo que no se tildó ese día. Escribir un peso sobre el precargado los mezcla ("36" más "80" da "3806"). El aviso "Entrenando" tapa "Guardar". Los cuatro, verificados.
2. **Uno se pierde.** La flecha va a un destino fijo y agrega historial; 19 de 36 pantallas no marcan pestaña; grupo, perfil ajeno y rutinas no tienen flecha.
3. **Descartar un entrenamiento es difícil y engañoso.**
4. **Los números no coinciden.** Inicio cuenta entrenamientos y el grupo cuenta días. El festejo y el detalle muestran puntos distintos.
5. **La competencia tiene agujeros de confianza.** Cualquier admin puede expulsar a quien creó el grupo, cambiar reglas o reabrir una temporada sin que nadie se entere.
6. **Llegar invitado son tres pasos.** Entrar al grupo no suma a la temporada.
7. **Lo social no se puede mirar.** El entrenamiento de un amigo no se abre desde las listas.
8. **El cierre de temporada no es un acontecimiento.**
9. **Quien no hace gimnasio es usuario de segunda.** No existe fútbol ni "otra".
10. **Inicio no contesta ninguna pregunta**: ocho bloques apilados.

Lo que funciona y se cuida: empezar una rutina reciente en un toque; el borrador en vivo sobrevive a recargas y el guardado no duplica; la fila propia del ranking; los nombres de los premios; crear una temporada con solo un nombre; la invitación sobrevive al registro; seguir responde al instante.

## 5. Dirección visual y sistema de diseño

Fuente: `INV/diseno/identidad-n-juego.md` y `INV/diseno/juego-kit.md`. Código de referencia: `app/dev/proto/n/juego/` (`tokens.css`, `_piezas/`). Muestra viva: `/dev/proto/n/juego/sistema`.

### Color

El color dice de qué habla un módulo, no en qué pantalla está.

| Color | Tipo de contenido |
|---|---|
| Lima | Lo que toca hacer y lo tuyo. No es fondo de módulo |
| Verde | Entrenar: rutinas, editor, registrar, detalle de un entrenamiento |
| Naranja | Constancia: días, semana, semanas seguidas |
| Azul | Competencia: temporada, puestos, tabla, premios |
| Rosa | La gente: perfiles, seguir, buscar, miembros, invitar |
| Gris | Herramientas: ajustes, administrar, notificaciones. También las tarjetas de actividad |
| Rojo | Borrar y errores |

Reglas: color lleno solo si adentro hay más de un dato; nada se dice solo con color; oro, plata y bronce son solo de puestos y premios; el entrenamiento en vivo no lleva naranja, azul ni dibujos. La pantalla llena de lima se descartó ("mucho amarillo"): el festejo usa fondo gris y color solo en la pieza de cada paso.

### Letra y medidas

Mona Sans. Cinco tamaños: 13, 15, 18, 24 y 34 px. Márgenes de 16, 12 entre módulos, 8 entre filas. Todo lo que se toca mide 44 × 44 como mínimo. Altos mínimos y no fijos: la letra del teléfono puede crecer.

### Piezas

Armazón (cabecera, barra, pila de abajo, capa), módulo, botón (uno principal por pantalla), hoja, campos, afiche y fichas de rutina, portada, semana, temporada (podio, fila de tabla, premio), pista, tarjeta de actividad, fila de persona, fila de serie, vacío con figura, cara y medalla. La tabla completa con propiedades está en `juego-kit.md`.

### Marca

Símbolo y logotipo en `INV/diseno/logotipo/para-compartir/`. Provisionales: Manu puede reemplazarlos por un trabajo de diseño sin tocar el resto. El ícono de la app, el adaptable y el monocromo de notificaciones se generan del símbolo (`INV/plataforma.md`, sección 6).

### Qué cambia en el código

- **Con variables en `app/globals.css`:** grises, lima y su tinta, radio de tarjeta, fuente.
- **Se retira:** `[data-theme="leo"]`, `src/lib/themes.ts` y el selector de tema.
- **Primitivas que cambian:** `Button` (canto y hundido), `Card` (sin borde, tonos), `Avatar`, `ProgressBar`, `Chip`, barra inferior.
- **Primitivas que faltan hoy:** fila de lista, encabezado de sección, fila de persona, tarjeta de actividad, menú de acciones, barra de acción fija, aviso en línea.
- **Íconos:** un solo juego; los emojis quedan solo en las cinco reacciones.
- `lint:colors` hay que ajustarlo para que proteja la paleta nueva.

## 6. Estructura, navegación y funciones

### Navegación

- La barra de hoy: Inicio, Grupos, (+) Registrar, Stats, Perfil. Toda pantalla que lleva barra marca su pestaña, aunque no sea raíz. Las pantallas de tarea (entrenar, registrar, festejo, editar, crear, borrar, entrar) no llevan barra, como en el prototipo: abajo queda solo su botón.
- **La flecha hace lo mismo que el atrás del teléfono.** Si no hay pantalla anterior (se entró por una notificación o un link), abre el padre.
- Toda pantalla que no es raíz tiene flecha.
- **Atrás desde una pestaña lleva a Inicio.** Desde la raíz de Grupos, Stats o Perfil, el atrás del teléfono va a Inicio, sin importar cómo se llegó a esa pestaña; desde Inicio, sale de la app. Las pantallas internas vuelven a la anterior. Límite del navegador: al entrar directo a una pestaña (dirección o notificación) y tocar atrás sin haber tocado antes la pantalla, se sale. _Cambiado por el dueño el 29-dic-2026 (prueba en teléfono, paso 20). Antes, atrás desde una pestaña salía de la app, o volvía a la pantalla interna desde la que se había tocado._
- Con una hoja abierta, atrás cierra la hoja.
- Lo enviado no queda atrás: después de guardar, atrás no vuelve al formulario.
- **Una sola pila abajo:** aviso de entrenamiento en curso, botón de guardar y barra se apilan en ese orden y nunca se tapan.
- En computadora se conserva el menú de arriba. No está dibujado; toma la piel nueva.

### Pantallas

Todas dibujadas a 375 × 812 y revisadas a 360 y 320 de ancho.

| Área | Qué hay | Dónde |
|---|---|---|
| Inicio | Afiche de la rutina que toca, las siguientes, registrar, tu semana, temporada, actividad mezclada (la tuya y la de tus amigos), la frase al pie | `home` y sus estados |
| Entrenar | En vivo, terminar y descartar, registrar algo ya hecho, festejo paso a paso, resumen | `vivo`, `registrar`, `listo`, `entrenamiento` |
| Rutinas y ejercicios | Lista, detalle, editor, buscador, "Cómo se hace", vista 3D, importar | `rutinas`, `rutina`, `ejercicios` |
| Grupo y temporada | Lista de grupos, grupo con la temporada adentro, tabla, reglas, administrar, cierre, entrega, resultados | `grupos`, `grupo`, `temporada`, `entrega` |
| Vos y la gente | Stats en cuatro preguntas, perfil, perfil ajeno, buscar personas | `stats`, `perfil`, `persona`, `personas` |
| Cuenta | Notificaciones, ajustes, entrar, recuperar contraseña, llegar invitado, errores | `avisos`, `ajustes`, `llegar`, `recuperar`, `sistema` |

### Funciones de producción

Se comparó producción contra el rediseño función por función: 546 funciones (`INV/inventario/`). La mayoría vuelve igual. El análisis está en `INV/inventario/00-analisis.md`.

**Cambian de forma** (aprobadas):

| Qué | Queda |
|---|---|
| Tipo de serie | Se elige de una lista con el nombre de cada tipo |
| Cargar ejercicios al registrar | Un botón que abre la lista de rutinas, con "Elegir a mano" arriba |
| Tabla final de la temporada | La lista, con fichas para elegir el dato: Puntos, Días, Semanas, Racha, Minutos |
| Notificaciones | Un interruptor por tipo; tocándolo se abre por dónde llega |
| Estadísticas | Cuatro preguntas, y lo menor en "Todos tus números" |
| Permiso de notificaciones | "¿Activar notificaciones?" en dos momentos: Inicio y el descanso del entrenamiento en vivo. El resumen no lo pide. Un solo permiso: dado en uno, no vuelve |
| Crear un ejercicio propio | Pide un músculo principal; el reparto es opcional |
| Insignias que suben a la vez | Todas en un paso; el festejo no pasa de siete |

No cambia: tus entrenamientos siguen mezclados con los de tus amigos en la actividad de Inicio.

**Se sacan** (aprobadas), con lo que queda en su lugar:

| Se va | Queda |
|---|---|
| La tira de fotos tipo historias | La foto de cada tarjeta se abre entera |
| Tus últimas novedades al fondo de Inicio | La campana, con su número |
| La página propia de la temporada | La temporada vive dentro del grupo |
| Los puntos en cada fila del historial | La fila marca solo si no sumó |
| La miniatura del ejercicio en cada fila | La miniatura en el buscador; "Cómo se hace" a un toque |
| Los kilos que venís moviendo, mientras entrenás | Los kilos del día, en el festejo y en el resumen |
| La pregunta "¿dejar de seguir?" | "Dejaste de seguir a Flor", con Deshacer |
| "Hola, Fede" | La frase de tu semana, en el título de "Tu semana" |
| Repetir la contraseña nueva | Un campo con el botón de ver lo escrito |
| Puntos y cantidad de miembros en la lista de grupos | Tu puesto y cuántos entrenaron hoy |
| La racha activa como tarjeta | Una línea cuando tu racha está en cero pero venís entrenando |
| El selector de tema | Un solo diseño |

No se saca: la frase que cambia al pie de Inicio.

Con la membresía automática (R4) dejan de existir además: unirte a la temporada, anotarte antes, salir de la temporada sin salir del grupo, y sus avisos.

**Funciones nuevas:**

- Dueño del grupo.
- Ajustes de la temporada: modo de puntos, y premios a la vista.
- "Se fue" y "Descalificado" en la tabla.
- Entrega de premios en la app, de a uno; y PDF de resultados para entregar en persona.
- Fútbol y "otra" como actividades.
- Borrar la cuenta.
- Invitar siendo miembro; vista previa del grupo para quien llega sin cuenta.
- El entrenamiento de un amigo se abre desde cualquier lista.
- Descartar un entrenamiento en vivo, dentro de "Terminar", con lo que se pierde escrito.
- Guardar los cambios del día en la rutina mostrando qué cambia, sin borrar lo que no se hizo.

### Lo que no tiene pantalla y se conserva

Para que nadie lo borre al reconstruir:

- Editar una rutina no borra el historial de sus series.
- La pantalla queda prendida mientras entrenás; suena y vibra al terminar el descanso.
- Un guardado repetido no duplica. Un error al guardar no pierde lo escrito.
- La hora se calcula sola con la duración.
- El buscador encuentra con errores de tipeo; las actividades que más hacés aparecen primero.
- Después de entrar, volvés a donde ibas.
- En la app real, "Terminar" queda visible junto al pedido de permiso del descanso.

## 7. Reglas que cambian

Ninguna se aplica a datos de producción sin que Manu vea antes el antes y el después. Detalle técnico en la sección 9.

| # | Regla | Cambia puntajes en curso |
|---|---|---|
| R1 | Una sola racha personal a la vista (semanas cumplidas). Los dos bonos de temporada siguen | No |
| R2 | Los siete premios de esfuerzo son de honor salvo que el admin les cargue puntos. Ya nacen en 0 hoy: se suma la etiqueta "De honor" y una advertencia al cargarles puntos | No |
| R3 | Dueño del grupo: solo él saca a un admin y borra o reabre una temporada. Cualquier admin cambia reglas o cierra antes, con aviso al grupo. Si se va, pasa al más antiguo dejando elegir. Borrar el grupo pide escribir el nombre | No |
| R4 | Entrar al grupo es entrar a la temporada. Quien entra tarde suma todo lo entrenado en las fechas. Quien se va queda al final, marcado "Se fue". Quien es expulsado por trampa queda "Descalificado", sin puntos ni premios. Lesionado: suma cero | Sí: las temporadas en curso migran, con vista previa |
| R5 | Modo de puntos por temporada: "Todos" (todos ven todo, por defecto), "Al de arriba" (ves lo tuyo y a cuánto estás del que tenés arriba) o "Nadie" (cada uno ve solo lo suyo). No cambia con la temporada empezada. La pantalla dice que es un juego, no un secreto. El admin puede ver los resultados antes de entregarlos y el grupo se entera | No |
| R6 | Se suman fútbol y "otra" (con nombre escrito). Entran con peso 1 a las temporadas abiertas que tienen todos los tipos prendidos; en las demás decide el admin | No al migrar; sí cuando alguien los use |
| R7 | Cambiar el objetivo semanal vale desde la semana siguiente | Corrige rachas hacia adelante |
| R8 | Se puede borrar la cuenta; en resultados viejos queda "Cuenta eliminada". La fila se vacía, no se borra | Solo si quien se borra está compitiendo: queda como "Se fue" |
| R9 | Cualquier miembro invita (el admin puede apagarlo). Sin cuenta, del grupo se ve nombre, lema, cuántos son, cuánto queda y tres caras | No |
| N1 | "Fue el primero en entrenar esta semana" y "lleva N semanas seguidas" nacen apagadas | No |
| N3 | La zona horaria de una cuenta nueva se toma del teléfono | No: solo cuentas nuevas |
| D3 | Tres ajustes por temporada: premios a la vista en el grupo, con sus puntos, con quién va ganando. Apagados por defecto. Las reglas siempre nombran los premios | No |

## 8. Consejo

Cinco voces, dos rondas sobre la candidata y una revisión del recorte de funciones (`INV/consejo/`).

**Consensos.** Las cinco aprueban la estructura y la identidad. "Uno se pierde" quedó resuelto en todas las cadenas probadas. Lo acordado por cuatro o cinco voces ya está en el prototipo (`INV/consejo/candidata-sintesis.md`).

**Desacuerdos que Manu resolvió.**

| Discusión | Consejo | Manu |
|---|---|---|
| Reacciones | 3 a 2 por "las que hay más Reaccionar" | Una tercera: sugerencias y "+" |
| Entrega | 3 a 2 por los siete de a uno | Los siete |
| Premios a la vista | 4 a 1 por no mostrarlos | Lo decide cada admin |
| Caras en el afiche | 4 a 1 por dejarlo sin caras | Sin caras, pero el motivador va en otro lugar |
| Botón y cara en Inicio | Dividido | Quedan |
| Cierre del festejo | El prototipo cerraba adentro | Termina en el resumen, como hoy |

**Desacuerdos que siguen.**

- La escéptica sostiene que las portadas con figura se pueden construir después. Se quedan; su reparo vale: la figura tiene que salir de los músculos de la rutina y no del nombre.
- Dos niveles de festejo (semana cumplida y día común): la escéptica prefiere uno.
- Dar puntos a premios de esfuerzo contradice el principio de constancia. Cuatro voces lo habían objetado. Queda como opción del admin, con advertencia.

**Riesgos.**

1. **Nada se probó con personas ni en un teléfono.** Todo es un navegador emulando un celular. Faltan el teclado sobre el entrenamiento en vivo, el atrás de Android, el sol y un lector de pantalla.
2. **El prototipo usa iniciales y dibujos.** Con fotos reales, los módulos de color pueden comportarse distinto.
3. **Juego puede volverse tablero** en pantallas con muchas cifras. La regla del color lleno hay que sostenerla al construir.
4. **Ocultar puntos no es un secreto.** Los puntos salen de una fórmula publicada y de duraciones que todos ven.
5. **"Quién va ganando cada premio" es caro:** hoy los premios se calculan solo al cerrar.
6. **No hay datos de uso** de lo que se saca.
7. **Con la letra al 200 %** quedan 26 textos cortados y botones a menos de 8 px entre sí.
8. **La vista 3D real** no se probó dentro del diseño.
9. **Capacitor:** el WebView no es Chrome. Compartir, descargar, imprimir, push y el atrás sobre una hoja necesitan trabajo propio (`INV/plataforma.md`). El PDF de resultados cae en ese grupo.

## 9. Impacto técnico

Fuente: `INV/auditoria-tecnica.md`, `INV/plataforma.md`, `INV/impacto-reglas/`.

**El código no frena el rediseño.** Los colores son tokens, la navegación sale de un archivo y las 36 rutas son Server Components que componen piezas chicas.

Lo que condiciona:

- **Historial.** No hay noción de origen; todo "volver" es un destino fijo. La regla nueva (flecha igual al atrás, con padre de respaldo) toca `PageHeader` y los `push` posteriores a acciones. Volver por historial no se anima con las transiciones de Next.
- **La pila de abajo.** Seis elementos flotantes calculan a mano su distancia a la barra. Pasa a tener un solo dueño.
- **Tests.** 301 selectores por rol o texto. Cambiar títulos y botones del vivo, registrar y festejo rompe `live-routine`, `log-workout`, `offline-retry` y los ayudantes. "Ver resumen" se conserva.
- **Tipografía.** Unas 520 clases de tamaño; los tokens nuevos se registran en `cn.ts`.

### Reglas y datos

Fuente: `INV/impacto-reglas/04-despues-de-la-segunda-entrevista.md`, leído contra el código de producción. Lo de mayor peso lo comprobé yo (`INV/verificaciones-director.md`).

| Decisión | Schema | Migra datos | Mueve puntajes en curso | Tamaño |
|---|---|---|---|---|
| D3 · Premios a la vista | `Season.showAwards`, `showAwardPoints`, `showAwardLeaders` | No | No | Mediano |
| R1 · Una sola racha | No | No | No | Chico |
| R2 · Premios de esfuerzo | No | No | No | Chico |
| R3 y N2 · Dueño | `Group.ownerId`; tres tipos de notificación | Sí: un dueño por grupo | No | Mediano a grande |
| R4 · Grupo es temporada, "Se fue", "Descalificado" | Columnas en `SeasonMember`; `SeasonStanding.state` | Sí, con antes y después | **Sí** | Grande |
| R5 · Modo de puntos | `Season.pointsVisibility` | No | No | Grande |
| R5 · Entrega y apertura | `Season.resultsOpenedAt`, `resultsOpenedById`, `resultsDelivery` | No | No | Mediano |
| R5 · PDF de resultados | No; suma una dependencia | No | No | Mediano |
| R6 · Fútbol y "otra" | `Activity.customCategoryName` y dos filas | Sí | Al usarse | Mediano |
| R7 · Objetivo con historial | Tabla `UserWeeklyGoal` | Sí: una fila por persona | No | Mediano |
| R8 · Borrar cuenta | `User.deletedAt` | No | Solo si compite | Grande |
| R9 · Invitar y vista previa | `Group.membersCanInvite` | No | No | Mediano |
| N1, N3, F4, F8, F9 | No | No | No | Chico |

**R4 es la única que mueve puntajes de temporadas en curso.** Es la única que necesita el antes y el después de cada ranking antes de aplicarse.

**Orden del schema** (una sola línea de trabajo, todo aditivo, una migración por paso): dueño e invitaciones; membresía; temporada; notificaciones; tipos de actividad; objetivo semanal; cuenta borrada. Las cargas de dueños, membresía y objetivo se repiten después del deploy, porque el código viejo sigue creando grupos y cuentas en el medio.

### Lo que la revisión encontró y cómo queda

Comprobado contra el código. Lo marcado **para confirmar** está en la sección 12.

1. **La entrega no puede ocurrir con el valor de hoy.** Una temporada nace en `auto`: al terminar, el sistema la cierra y la publica sola (`src/server/seasons/lifecycle.ts:18-47`). El admin no llega a elegir entre la app y el PDF. Queda: las temporadas nuevas se cierran solas al terminar, sin publicar; el admin entrega y publica. Las que hoy están en `auto` siguen igual. Si ningún admin hizo nada con los resultados (no los abrió, no descargó el PDF, no empezó la entrega), se publican solos después de un tiempo; si alguno hizo algo, no se publican solos nunca. Pide guardar cuándo se abrieron, que ya está en el schema propuesto (`resultsOpenedAt`).
2. **"Fede vio los resultados" pide un botón.** Hoy el admin ve tabla y ganadores con solo abrir la página (`src/features/season/data.ts:85-87`). Queda: "Ver resultados" guarda quién y cuándo, y hasta ese toque el servidor no manda los datos. Descargar el PDF cuenta como verlos.
3. **"Se fue" hace visible la expulsión del líder, no la impide.** Quien se va queda sin puesto y los demás suben. Lo que sí se cierra es hacerlo después del final.
4. **Descalificar con la temporada cerrada** toca solo a esa persona, los puestos y sus premios; no recalcula a los demás. Antes de publicar, cualquier admin con aviso; después de publicar, o si es a un admin, solo el dueño. Es reversible.
5. **Las fechas no pueden esquivar al dueño.** El estado de la temporada sale de sus fechas y cualquier admin las edita (`src/server/actions/seasons.ts:122-159`). Queda: con la temporada empezada el inicio no se mueve, y adelantar el fin cuenta como cierre anticipado, con aviso.
6. **Un expulsado vuelve solo con invitación de un admin.** Con R9 invita cualquier miembro; sin esta regla, cualquiera trae de vuelta a un descalificado. Si estaba descalificado, sigue descalificado.
7. **"Quién va ganando" solo en el modo "todos ven todo".** En "Al de arriba" también revela. "El Fantasma" y "Asistencia perfecta" quedan fuera de esa vista: uno señalaría en vivo a quien menos entrena y el otro no tiene ganador posible hasta la última semana.
8. **N1 apaga las dos notificaciones también a quienes ya usan la app,** salvo a quien las haya tocado en Ajustes: el valor por defecto se lee en el momento (`src/server/notifications/preferences.ts:44-61`). **Para confirmar.**
9. **La migración de R4 devuelve a la tabla a gente que se fue hace semanas,** como "Se fue". La vista previa los lista aparte.
10. **Las notificaciones que no nacen de una acción salen una vez por día,** a las 9:30 de Buenos Aires. "Último día de la temporada" llega a esa hora.
11. **La semana personal cuenta entrenamientos y la del grupo cuenta días** (`src/server/stats/compute.ts:5`). R1 no las unifica. Manu confirmó unificarlas en días, hacia adelante (A4).

Dos arreglos no dependen del rediseño y se pueden adelantar: irse o ser expulsado después del final ya no cambia resultados, y el correo semanal no manda puestos de temporadas sin publicar.

### PDF de resultados

Dos caminos: una página imprimible con estilos de impresión, o generar el archivo en el servidor. `window.print()` no funciona dentro de la app Android con Capacitor, y descargar un archivo ahí necesita un plugin. Se genera el archivo en el servidor y se comparte o descarga: sirve igual en la web, en la PWA y en Android.

## 10. Plan maestro

Un solo cambio grande, en una rama de integración que sale de `rework/v2`. Se organiza como pide `docs/superpowers/plans/2026-10-31-el-bravo-v2/ORQUESTACION.md`: plan por olas, un agente por línea de trabajo en su worktree con su base, tabla de propiedad de archivos, cambios de schema en una sola línea secuencial, TDD, un commit por tarea, revisión de cada rama antes de mergear, y los seis gates (`typecheck`, `lint`, `lint:colors`, `test`, `test:int`, `test:e2e`) más la verificación a 375 px.

| Ola | Qué | En paralelo | Depende de |
|---|---|---|---|
| 0 · Cimientos | Variables de Juego, Mona Sans, retirar "leo", primitivas, íconos, `lint:colors`. Armazón: barra, cabeceras, pila de abajo, regla de volver. Marca: ícono, adaptable, monocromo, arranque | 2: aspecto y armazón | — |
| 1 · Schema | Todas las columnas y tablas nuevas, con sus scripts de datos y su vista previa | 1, secuencial | 0 |
| 2 · Pantallas | Inicio y actividad · Entrenar · Rutinas y ejercicios · Grupo y temporada · Vos, gente y cuenta | 5 | 0; lee el schema de 1 |
| 3 · Reglas | Dueño · Membresía automática y migración · Modo de puntos, cierre, entrega y PDF · Premios de esfuerzo · Objetivo con historial · Borrar cuenta · Invitar y vista previa · Notificaciones y zona horaria | 3 o 4, según propiedad de archivos | 1 y 2 |
| 4 · Verificación | Teléfono Android real, lector de pantalla, letra grande, e2e completos, recorrido de las diez tareas | 1 | 3 |
| 5 · Publicación | La decide Manu. Un push a `main` es un deploy. Antes: vista previa de la migración sobre una copia de producción | — | 4 |

Ayuda ("Cómo funciona El Bravo" y "Contanos un problema") entra en la ola 2, con Vos, gente y cuenta. Está dibujada en `/dev/proto/bravo/ayuda`. A dónde llega el reporte está en la sección 12; si queda guardado en la app, suma una tabla a la ola 1 y una pantalla para leerlos, que no está dibujada.

Las cuatro pérdidas de datos del diagnóstico se arreglan dentro de la ola 2 (Entrenar y Rutinas). Son arreglos acotados: si Manu quiere, se pueden adelantar a producción sin esperar el resto.

**Señales para frenar y consultar:** un caso real en que los puntos se sientan injustos; cualquier operación contra la base o el almacenamiento de producción; crear cuentas en servicios externos; borrar datos.

**Fuera de este cambio,** para después:

- Guías de primer uso más allá de la llegada por invitación.
- Detectar capturas de pantalla: solo con Capacitor, desde Android 14.
- Que la gente elija la portada de su rutina.

## 11. Lo que no se probó

- Nada con personas ni en un teléfono real.
- El teclado abierto sobre el entrenamiento en vivo, el atrás de Android y un lector de pantalla.
- Fotos reales en lugar de iniciales y dibujos.
- Los usuarios simulados y el consejo son puntos de vista, no investigación.
- Las pantallas de funciones recuperadas pasaron por control de calidad, no por usuarios simulados.
- Cuánto se usa cada función que se saca.
- La vista 3D real dentro del diseño.
- Lo que cambió con la segunda entrevista (sección 12) se revisó con capturas, sin recorridos de usuarios simulados ni consejo.

## 12. Para confirmar

**Estado al 28-dic, después de las dos respuestas de Manu** (`entrevistas/03-respuestas-confirmacion.md`). Está todo confirmado. Falta su aprobación explícita para escribir el plan.

| Confirmado | Cómo queda |
|---|---|
| A1 | La sugerencia de reacción es la misma tecla de una reacción, sin número. Ni punteada ni gris |
| A2 | "Ya entrenaron hoy": una línea bajo el afiche |
| A3 | El reporte queda guardado en la app. Falta dibujar dónde se leen |
| B1 | El resumen no pide el permiso de notificaciones |
| B2 a B8 | Como están abajo |
| C1 | Sin plazo fijo. Los resultados se publican solos solo si ningún admin hizo nada con ellos (abrirlos, descargar el PDF, empezar la entrega) durante 7 días desde el cierre, con notificación dos días antes. Si alguno hizo algo, no se publican solos nunca: recordatorio semanal a los admins. Los 7 días son míos |
| C2, C3 | Como están abajo |
| D1, D3, D5 | Como están dibujadas |
| D2 · reglas | De los demás se ve la semana (2 de 3 días) y las semanas cumplidas, igual que en "Todos". No se ven puntos ni puesto. Orden alfabético. Sin frases que expliquen lo tapado. La cuenta regresiva dice "días para la coronación" |
| D2 · forma | **Tabla a ciegas:** la tabla de "Todos" fila por fila, con una ficha "?" donde irían los puntos y otra donde iría el puesto. Tu fila en lima con tus números. En "Al de arriba", quien tenés arriba va destapado y enganchado sobre tu fila, con la diferencia. Imagen `entrevistas/04-modos-tapados/m5-elegido.png`. En la hoja "Ver los 10" no se ven los días totales de los demás (decisión mía: son casi el orden de la tabla) |
| D4 | Borrar la cuenta pide la contraseña y escribir BORRAR |
| A4 | La semana personal pasa a contarse en **días**, como la de la temporada, desde la semana siguiente al cambio. Las rachas ya ganadas no se recalculan |

Lo que sigue es la lista como se le presentó, para que se entienda cada código. Donde dice otra cosa que las dos tablas de arriba, valen las de arriba.

Las imágenes están en `docs/superpowers/research/2026-12-26-evolucion-ux-ui/entrevistas/03-confirmar/`, con el mismo código que cada punto. Todo se puede abrir y tocar en `/dev/proto/bravo` (fila "Después de la segunda entrevista") y en `/dev/proto/bravo/funciones`.

### A · Para elegir

| # | Qué | Opciones | Recomiendo | Imagen |
|---|---|---|---|---|
| A1 | La sugerencia de reacción cuando nadie reaccionó | a) borde punteado · b) gris claro | a. Se lee como "todavía no está" y no se confunde con un botón apagado | `a1-reacciones.png` |
| A2 | Dónde va "ya entrenaron hoy" | a) una línea bajo el afiche · b) dentro del módulo de la temporada · c) como título de la actividad · d) en ningún lado | a. Es lo primero que se ve, no ocupa el afiche y no depende de estar en una temporada | `a2-ya-entrenaron-hoy.png` |
| A3 | A dónde llega "Contanos un problema" | a) queda guardado en la app · b) se abre WhatsApp con el texto armado · c) mail | a. En b la app no sabe si lo mandaste y la foto no viaja; c depende de que el correo esté activo. Con a falta una pantalla para leerlos, que no está dibujada | `a3-reporte.png` |
| A4 | Tu semana personal cuenta **entrenamientos** y la de la temporada cuenta **días** (`src/server/stats/compute.ts:5`). Quien entrena dos veces en un día suma 2 en la personal y 1 en la temporada. Producción ya le dice "días" a las dos | a) unificar en días, hacia adelante: desde la semana siguiente al cambio · b) dejar las dos y nombrarlas distinto | a. Una sola idea de "semana cumplida". Cambia rachas e insignias de quien hace doble turno; no pude medir cuánta gente es, porque no toco producción. El prototipo ya dice "días" en todos lados | — |

### B · Mis lecturas de tus respuestas

| # | Dijiste | Entendí | Imagen |
|---|---|---|---|
| B1 | D6: mejor el resumen de entrenamiento | El festejo termina en "Ver resumen". El resumen es la pantalla del entrenamiento, con una franja arriba mientras está recién terminado: foto, quién lo ve y la rutina si cambiaste algo | `b1-resumen.png` |
| B2 | D3: que los premios se vean es un ajuste del admin; las reglas siempre los nombran | Tres interruptores en la temporada, apagados por defecto. Las reglas muestran siempre los premios **con sus puntos**; los interruptores solo gobiernan la vista del grupo | `b2-premios.png` |
| B3 | R4.2: si fue expulsado, ver si fue por trampa | Al expulsar se elige: "Quedan como están" (queda al final, "Se fue", con sus puntos) o "Anularlos por trampa" ("Descalificado", sin puntos ni premios, y el grupo lo ve). Quien vuelve recupera su lugar; un expulsado vuelve solo con invitación de un admin, y si estaba descalificado sigue descalificado | `b3-se-fue.png` |
| B4 | R5.4 y R5.5: cada grupo elige app o PDF; el admin puede espiar | El admin elige al terminar la temporada. "Ver los resultados" queda registrado y el grupo ve una línea neutra: "Flor vio los resultados para preparar la entrega". Descargar el PDF cuenta como verlos | `b4-cierre.png` |
| B5 | F6: "¿Activar notificaciones?" | En toda la app dice "Notificaciones", no "Avisos". Producción ya lo dice así | `b1-resumen.png`, tercera pantalla |
| B6 | N2, sin responder | Por analogía con R3: reabrir una temporada, solo el dueño; cerrarla antes, cualquier admin con aviso al grupo | `d3-fechas.png` |
| B7 | R2: de honor por defecto, el admin puede darles puntos | Cambia un principio: "los puntos nunca miden esfuerzo" pasa a "por defecto". Al cargarle puntos a un premio de esfuerzo, la pantalla avisa que deja de ser una temporada solo de constancia | — |
| B8 | F7: tus entrenamientos, mezclados con los de tus amigos | En Inicio van en la misma lista, por hora. En el tuyo sin reacciones se ve solo el "+". En el detalle de un entrenamiento siguen los cinco botones de reacción | `a1-reacciones.png` |

### C · Lo que apareció al revisar el código

| # | Qué pasa hoy | Qué propongo | Por qué te lo pregunto |
|---|---|---|---|
| C1 | Una temporada nueva nace con "publicar sola": al terminar se cierra y se publica sin que nadie haga nada | Las temporadas nuevas se cierran solas y **no** se publican solas: el admin entrega y publica. Si pasan 7 días sin publicar, se publican solas, con una notificación al admin dos días antes. Las que ya existen siguen como están. **Cambiado por el dueño el 29-dic-2026 (decisión 2):** las que ya existen y "decide el admin" también se publican solas a los 7 días si nadie las toca, con el aviso dos días antes; las que un admin ya cerró y no publicó siguen esperándolo | Sin esto no hay entrega posible. El plazo de 7 días es mío. En el prototipo salió la opción "Resultados al terminar" del asistente |
| C2 | Las dos notificaciones que nacen apagadas (N1) leen su valor por defecto en el momento | Se apagan también para quienes ya usan la app y nunca las tocaron en Ajustes | La alternativa es apagarlas solo en cuentas nuevas, que pide guardar el valor de cada persona antes del cambio |
| C3 | Fútbol y "otra" no existen | Entran con peso 1 a las temporadas abiertas que tienen todos los tipos prendidos; en las demás decide el admin | Es la única parte de R6 que toca temporadas en curso |

### D · Reglas que aprobaste, ahora dibujadas

Las aprobaste en la segunda entrevista sin verlas. Acá están, con lo que tuve que decidir al dibujarlas.

| # | Regla | Lo que decidí al dibujarla | Imagen |
|---|---|---|---|
| D1 | R4 y R9: entrar al grupo es entrar a la temporada; invita cualquier miembro | Salieron "Sumarme a la temporada", "Salir de la temporada" y anotarse a la próxima. Al llegar invitado hay un solo botón. Quien entra tarde aparece en la tabla con lo que entrenó, y la actividad del grupo lo dice. No hay pausa por lesión: se queda y suma cero. Un miembro invita, pero solo quien administra genera un código nuevo | `d1-entrar.png` |
| D2 | R5: quién ve los puntos | Los nombres son míos: **"Todos"**, **"Al de arriba"** y **"Nadie"**. En los dos modos que tapan ves siempre tus puntos y quién cumplió su semana; no ves la tira semana por semana de los demás. En "Al de arriba" ves tu puesto. "Quién va ganando" cada premio solo se puede prender en "Todos". Con los resultados publicados se ve todo | `d2a-puntos-ajuste.png`, `d2b-puntos-grupo.png`, `d2c-puntos-inicio-festejo.png` |
| D3 | R3: las fechas no esquivan al dueño | Con la temporada empezada el inicio no se mueve. Adelantar el final pide confirmar al guardar y avisa al grupo | `d3-fechas.png` |
| D4 | R8: borrar la cuenta | Pide escribir BORRAR. Si sos dueño de un grupo, primero hay que pasarlo. **Para decidir:** si además pide la contraseña. Recomiendo que sí: es lo único que frena a alguien con tu teléfono desbloqueado | `d4-borrar-cuenta.png` |
| D5 | R7, N3, N1 y R6: objetivo, zona horaria, notificaciones y "Otra" | El objetivo nuevo vale desde el lunes y la pantalla lo dice solo si lo cambiaste. La zona horaria dice de dónde salió; en las cuentas que ya existen va a decir solo la zona, porque nacieron con Buenos Aires. "Otra" pide un nombre y ese nombre es el que se ve después | `d5-perfil.png` |

### Lo que resolví yo y podés cambiar

Son consecuencias de tus respuestas. Están en la sección 9, "Lo que la revisión encontró y cómo queda": descalificar con la temporada cerrada toca solo a esa persona; "quién va ganando" no incluye "El Fantasma" ni "Asistencia perfecta"; la migración de R4 devuelve a la tabla, como "Se fue", a gente que se fue hace semanas; el PDF se arma en el servidor.

### Lo que queda sin dibujar

- La pantalla para leer los reportes de "Contanos un problema" (A3 quedó en la app): va al plan.
- El PDF real: hay una vista previa de cómo sale cada hoja.
- Los estados "recién entró", "se fue" y "descalificado" con los puntos tapados, y el grupo después de entrenar en esos modos.
- Los modos "Al de arriba" y "Nadie" en Stats, el perfil propio y ajeno, el detalle de un entrenamiento ajeno y la campana. El modo no se arrastra de una pantalla a otra del prototipo: cada vista se abre con su parámetro.
- "Cuenta eliminada" dentro de una tabla de resultados: está dibujada la fila suelta.
- Pasar el grupo a otra persona sin salir de él.
- La actividad "Otra" al terminar un entrenamiento en vivo no pide nombre todavía.
