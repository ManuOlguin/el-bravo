/** "Cómo funciona El Bravo". Sin números: cada temporada puede tener los suyos. */
export type HelpItem = { question: string; answer: string };

export const HELP_ITEMS: HelpItem[] = [
  {
    question: "¿Cómo se suman los puntos?",
    answer:
      "En una temporada, suma cada día que llega al mínimo de minutos. Más tiempo suma más, cada vez más despacio. Cumplir la semana y sostenerlo suma extra.",
  },
  {
    question: "¿Suma el peso que levanto?",
    answer: "No para los puntos de cada día. Solo cuenta si tu temporada juega el premio de kilos, que puede dar puntos.",
  },
  {
    question: "¿Qué es mi semana?",
    answer:
      "Va de lunes a domingo. La cumplís al llegar a tu objetivo de días, que elegís en Ajustes. Si lo cambiás, vale desde el lunes que viene. En una temporada, el objetivo lo elige quien administra.",
  },
  {
    question: "¿Qué es mi racha?",
    answer: "Las semanas seguidas que cumpliste tu objetivo. La semana en curso no la corta hasta que termina.",
  },
  {
    question: "¿Qué es una temporada?",
    answer:
      "Una competencia de tu grupo, con fecha de inicio y de fin. La gana quien termina con más puntos. Con empate pesan las semanas cumplidas y después los días.",
  },
  {
    question: "¿Qué son los premios?",
    answer:
      "Reconocimientos al final de la temporada: más días, más minutos y otros. Quien administra elige cuáles se juegan y si dan puntos.",
  },
  {
    question: "¿Y las insignias?",
    answer: "Son tuyas, no de una temporada. Se ganan con todo lo que llevás entrenado y suben de rango: Bronce, Plata, Oro y Platino.",
  },
  {
    question: "¿Qué pasa si me voy de un grupo?",
    answer: "En la temporada en curso quedás al final de la tabla, con tus puntos y la marca «Se fue». Si volvés, recuperás tu lugar.",
  },
  {
    question: "¿Quién es el dueño de un grupo?",
    answer: "Quien lo creó, o a quien se lo pasó. Es el único que puede borrar el grupo, pasárselo a otra persona y sacar a un admin.",
  },
  {
    question: "¿Quién ve mis puntos?",
    answer:
      "Depende de cada temporada. Todos: se ve la tabla entera. Al de arriba: ves tus puntos, tu puesto y a cuánto estás del que sigue. Nadie: cada uno ve los suyos hasta el final. No cambia con la temporada empezada. Con los resultados publicados se ve todo.",
  },
  {
    question: "¿Qué pasa cuando termina una temporada?",
    answer:
      "Se cierra sola y los puntos quedan congelados. Un admin entrega los premios, en la app o en PDF, y ahí se ven los resultados. Si un admin los mira antes, el grupo lo ve. Si nadie los abre en 7 días, se publican solos.",
  },
  {
    question: "¿Qué pasa si borro mi cuenta?",
    answer:
      "Se borran tu perfil, tus rutinas, tus entrenamientos y tus fotos. En las temporadas terminadas queda tu lugar, como “Cuenta eliminada”. En una en curso quedás al final, como quien se fue. No se puede deshacer.",
  },
];

export const HELP_FOOTNOTE = "Cuánto vale cada cosa cambia según la temporada. Los números de la tuya están en tu grupo, en “¿Cómo se suman?”.";
