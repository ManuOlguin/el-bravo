/**
 * "Qué hay de nuevo" (hoja portado de el-bravo-prod). Al publicar una versión nueva: cambiar `CHANGELOG_VERSION`
 * y las secciones. La fila de Ajustes muestra un punto hasta que cada persona la abre (por dispositivo).
 */
export const CHANGELOG_VERSION = "v3 · Ene 2027";
/** Dónde se guarda la versión leída. */
export const CHANGELOG_SEEN_KEY = "elbravo:changelog-seen";

export type ChangelogSection = { label: string; tone: "important" | "new" | "improved" | "fixed"; items: { title: string; desc: string }[] };

export const CHANGELOG: ChangelogSection[] = [
  {
    label: "Importante",
    tone: "important",
    items: [
      {
        title: "Estar en el grupo es estar en la temporada",
        desc: "Ya no hay que sumarse aparte. Si estabas en un grupo pero no en su temporada, o habías salido, ahora competís, con todo lo que entrenaste desde que empezó. Puede cambiar algún puesto.",
      },
      {
        title: "El que se va, queda",
        desc: "Aparece al final de la tabla con la marca «Se fue» y ya no compite. Si alguien se fue de tu grupo durante la temporada, lo vas a ver ahí.",
      },
      {
        title: "Tu semana cuenta días",
        desc: "Dos entrenamientos en un día suman un día, igual que en la temporada. Las rachas que ya tenés no se tocan.",
      },
      {
        title: "Cambiar tu objetivo vale desde el lunes",
        desc: "Esta semana y las anteriores quedan como fueron.",
      },
      {
        title: "Los resultados no quedan en el aire",
        desc: "Las temporadas nuevas no se publican solas al terminar: quien administra decide cuándo se ven. Si nadie los abre, se publican a los 7 días. Las que ya publicabas a mano siguen la misma regla, salvo las que ya cerraste. A quien administra le llega una notificación antes.",
      },
    ],
  },
  {
    label: "Nuevo",
    tone: "new",
    items: [
      {
        title: "Botón Entrenar",
        desc: "En el medio de la barra: tus rutinas, un entrenamiento en blanco o registrar uno que ya hiciste.",
      },
      { title: "Pausar el entrenamiento", desc: "El reloj se frena y la pausa no cuenta. También podés pausarlo desde otra pantalla." },
      { title: "Dos notas por entrenamiento", desc: "Una para tus amigos y otra solo para vos." },
      {
        title: "Stats más claras",
        desc: "Tus últimas 12 semanas en cuadraditos, uno por día que entrenaste, y un calendario para ver lo que hiciste cada mes o un día puntual.",
      },
      { title: "Rutinas de tu gente", desc: "Mirá las rutinas públicas de tus amigos y copiate la que quieras." },
      { title: "Reaccioná con el emoji que quieras", desc: "Tocá el + y elegí. Mantené apretada una reacción para ver quiénes fueron." },
      {
        title: "Cualquiera puede invitar",
        desc: "Todos los miembros pueden pasar el link y el código. Si administrás, lo podés cambiar en Editar el grupo.",
      },
      {
        title: "Los grupos tienen dueño",
        desc: "Es quien lo creó. Nadie lo puede sacar, y solo esa persona puede sacar a un admin, reabrir una temporada o pasarle el grupo a otro.",
      },
      { title: "La entrega de premios", desc: "En la app, de a un premio, o con un PDF para hacerla en persona." },
      {
        title: "Puntos a la vista, o no",
        desc: "Al crear una temporada elegís: todos ven todo, cada uno ve a cuánto está del de arriba, o nadie ve los puntos ajenos hasta el final.",
      },
      { title: "Fútbol y Otra", desc: "Si elegís Otra, le ponés el nombre que quieras." },
      { title: "Ayuda", desc: "Las reglas explicadas y un lugar para contarnos si algo anda mal. Está en Ajustes." },
      { title: "Borrar tu cuenta", desc: "Desde Ajustes. No se puede deshacer." },
    ],
  },
  {
    label: "Mejorado",
    tone: "improved",
    items: [
      { title: "Todo se ve distinto", desc: "Colores, letra, botones y dibujos nuevos. Ahora hay un solo diseño, oscuro." },
      { title: "Volver es volver", desc: "La flecha y el atrás del teléfono te llevan a donde estabas. Desde Grupos, Stats y Perfil, el atrás va a Inicio." },
      {
        title: "Otras notificaciones",
        desc: "«Arranque de semana» y «Rachas» quedan apagadas, salvo que ya las hayas configurado. Se suman tres: te falta poco para cumplir la semana, queda poco de temporada y te vienen alcanzando. Las cambiás en Ajustes → Notificaciones.",
      },
    ],
  },
  {
    label: "Corregido",
    tone: "fixed",
    items: [
      {
        title: "No se pierde lo que cargaste",
        desc: "Salir de una rutina con cambios te pregunta antes, y actualizar los pesos ya no borra ejercicios que no hiciste ese día.",
      },
      { title: "Escribir un peso lo reemplaza", desc: "Antes se mezclaba con el que ya estaba." },
      { title: "El botón Guardar no queda tapado", desc: "Ni con un entrenamiento en curso." },
      { title: "El aviso del descanso no se corta", desc: "Suena entero, también si cambiás de pantalla en la app." },
    ],
  },
];
