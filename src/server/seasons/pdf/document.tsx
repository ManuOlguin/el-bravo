import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { FIXED_COLORS } from "@/src/lib/fixed-colors";
import { plural } from "@/src/lib/plural";
import type { ResultsDocument } from "../results";
import { clip, clipWords, fitNames, textWidth } from "./fit";

const font = (file: string) => path.join(process.cwd(), "src/server/seasons/pdf/fonts", file);
const WEIGHTS = [400, 600, 800];
Font.register({ family: "Mona", fonts: WEIGHTS.map((w) => ({ src: font(`mona-${w}.woff`), fontWeight: w })) });
// Letras de otros idiomas ("Łukasz"): el archivo principal no las trae.
Font.register({ family: "MonaExt", fonts: WEIGHTS.map((w) => ({ src: font(`mona-ext-${w}.woff`), fontWeight: w })) });
Font.registerHyphenationCallback((word) => [word]); // sin guiones: un nombre no se parte

const INK = FIXED_COLORS["on-primary"];
const s = StyleSheet.create({
  page: { fontFamily: ["Mona", "MonaExt"], color: INK, padding: 48, paddingBottom: 72 },
  center: { flexGrow: 1, justifyContent: "center", alignItems: "center", textAlign: "center" },
  cut: { width: "100%", borderWidth: 2, borderStyle: "dashed", borderColor: INK, borderRadius: 14, paddingVertical: 48, paddingHorizontal: 24, alignItems: "center", textAlign: "center" },
  title: { fontSize: 34, fontWeight: 800, textAlign: "center" },
  row: { flexDirection: "row", paddingVertical: 5, fontSize: 13 },
  cell: { width: "50%", paddingRight: 16, marginBottom: 26 },
  head: { flexDirection: "row", alignItems: "flex-end", paddingBottom: 6, marginBottom: 4, fontSize: 10, fontWeight: 600, borderBottomWidth: 1, borderColor: INK },
  footer: { position: "absolute", bottom: 32, left: 48, right: 48, fontSize: 11, textAlign: "center" },
});

/** Las fuentes traen letras latinas, no emojis ni otros alfabetos: lo que falta saldría como un signo cualquiera. */
export function printable(text: string, fallback = "Usuario"): string {
  return text.replace(/[^\u0020-\u007e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2027]/gu, "").replace(/\s+/g, " ").trim() || fallback;
}

/** Lo que queda para el nombre dentro del recuadro de un premio y a lo ancho de la hoja. */
const CUT = { width: 447, height: 240 };
const PAGE_WIDTH = 499;
const PODIUM_HEIGHT = 670;

const Footer = ({ doc }: { doc: ResultsDocument }) => (
  <Text fixed style={s.footer} render={({ pageNumber, totalPages }) => `${clip(doc.group, 11, 200)} · ${clip(doc.season, 11, 200)} · hoja ${pageNumber} de ${totalPages}`} />
);

function AwardPage({ doc, award }: { doc: ResultsDocument; award: ResultsDocument["awards"][number] }) {
  const winners = fitNames(award.winners.length ? award.winners : ["Sin ganador"], CUT);
  const points = award.points ? `+${plural(award.points, "punto", "puntos")}${award.winners.length > 1 ? " cada uno" : ""}` : "De honor";
  return (
    <Page size="A4" style={s.page}>
      <View style={s.center}>
        <View style={s.cut}>
          <Text style={{ fontSize: 14, fontWeight: 600 }}>Premio</Text>
          <Text style={{ ...s.title, marginTop: 8 }}>{award.name}</Text>
          <Text style={{ fontSize: 15, marginTop: 4 }}>{award.detail}</Text>
          <Text style={{ fontSize: winners.size, fontWeight: 800, marginTop: 40 }}>{winners.text}</Text>
          {award.value ? <Text style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>{award.value}</Text> : null}
          <Text style={{ fontSize: 18, fontWeight: 800, marginTop: 20 }}>{points}</Text>
        </View>
        <Text style={{ fontSize: 12, marginTop: 16 }}>Recortá por la línea punteada.</Text>
        {award.runnersUp.length ? (
          <View style={{ width: RUNNERS.width, marginTop: 24 }}>
            {award.runnersUp.map((r) => (
              <Runner key={r.rank} {...r} />
            ))}
          </View>
        ) : null}
      </View>
      <Footer doc={doc} />
    </Page>
  );
}

/** Segundo y tercero van debajo del recuadro: para contarlos en la entrega, sin que queden en el papel del ganador. Un renglón cada uno. */
const RUNNERS = { width: 440, rank: 32, size: 14 };
function Runner({ rank, names, value }: ResultsDocument["awards"][number]["runnersUp"][number]) {
  const room = RUNNERS.width - RUNNERS.rank - textWidth(value) * RUNNERS.size - 16;
  const who = fitNames(names, { width: room, height: RUNNERS.size * 1.5, largest: RUNNERS.size });
  return (
    <View wrap={false} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 4, fontSize: RUNNERS.size }}>
      <Text style={{ width: RUNNERS.rank, textAlign: "left" }}>{rank}.º</Text>
      <Text style={{ flex: 1, textAlign: "left", fontWeight: 800, fontSize: who.size }}>{who.text}</Text>
      <Text style={{ paddingLeft: 16 }}>{value}</Text>
    </View>
  );
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase("es-AR") + text.slice(1);

function NumbersPage({ doc }: { doc: ResultsDocument }) {
  const width = PAGE_WIDTH / 2 - 16;
  return (
    <Page size="A4" style={s.page}>
      <Text style={s.title}>La temporada en números</Text>
      <Text style={{ fontSize: 13, textAlign: "center", marginTop: 4, marginBottom: 36 }}>{doc.dates}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {doc.numbers.map((n) => {
          const value = fitNames([capital(n.value)], { width, height: 60, largest: 32 });
          return (
            <View key={n.label} wrap={false} style={s.cell}>
              <Text style={{ fontSize: 12, fontWeight: 600 }}>{capital(n.label)}</Text>
              <Text style={{ fontSize: value.size, fontWeight: 800 }}>{value.text}</Text>
              {n.hint ? <Text style={{ fontSize: 12 }}>{n.hint}</Text> : null}
            </View>
          );
        })}
      </View>
      <Footer doc={doc} />
    </Page>
  );
}

const COLUMNS = [
  { key: "days", label: "Días", width: 44 },
  { key: "workouts", label: "Entrena-\nmientos", width: 62 },
  { key: "hours", label: "Horas", width: 48 },
  { key: "weeks", label: "Semanas\ncumplidas", width: 68 },
  { key: "streak", label: "Mejor\nracha", width: 48 },
] as const;

function PeoplePage({ doc }: { doc: ResultsDocument }) {
  const room = PAGE_WIDTH - COLUMNS.reduce((n, c) => n + c.width, 0) - 12;
  return (
    <Page size="A4" style={s.page}>
      <Text style={{ ...s.title, marginBottom: 20 }}>Los números de cada uno</Text>
      {/* Si la lista sigue en otra hoja, los títulos de las columnas también. */}
      <View fixed style={s.head}>
        <Text style={{ flex: 1 }}>Nombre</Text>
        {COLUMNS.map((c) => (
          <Text key={c.key} style={{ width: c.width, textAlign: "right" }}>
            {c.label}
          </Text>
        ))}
      </View>
      {doc.people.map((p, i) => (
        <View key={i} style={s.row} wrap={false}>
          <Text style={{ flex: 1, paddingRight: 12 }}>{clipWords(p.name, 13, room)}</Text>
          {COLUMNS.map((c) => (
            <Text key={c.key} style={{ width: c.width, textAlign: "right" }}>
              {p[c.key]}
            </Text>
          ))}
        </View>
      ))}
      <Footer doc={doc} />
    </Page>
  );
}

const Row = ({ rank, name, points }: { rank: string; name: string; points: string }) => (
  <View style={s.row} wrap={false}>
    <Text style={{ width: 44 }}>{rank}</Text>
    <Text style={{ flex: 1, paddingRight: 12 }}>{clipWords(name, 13, 380)}</Text>
    <Text style={{ fontWeight: 800 }}>{points}</Text>
  </View>
);

export function ResultsPdf({ doc }: { doc: ResultsDocument }) {
  // Con más de tres (hay empates) todo se achica para entrar en una hoja.
  const tight = doc.podium.length > 3;
  const gap = tight ? 14 : 32;
  const box = { width: PAGE_WIDTH, height: PODIUM_HEIGHT / doc.podium.length - gap - 50, largest: tight ? 24 : 42 };
  const podium = doc.podium.map((p) => ({ ...p, ...fitNames([p.name], box) }));
  return (
    <Document title={`${doc.season} · ${doc.group}`} language="es-AR">
      {doc.awards.map((a) => (
        <AwardPage key={a.name} doc={doc} award={a} />
      ))}
      <Page size="A4" style={s.page}>
        <View style={s.center}>
          <Text style={s.title}>El podio</Text>
          {podium.map((p, i) => (
            <View key={i} wrap={false} style={{ marginTop: gap, alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: 600 }}>{p.rank}.º</Text>
              <Text style={{ fontSize: p.size, fontWeight: 800, textAlign: "center" }}>{p.text}</Text>
              <Text style={{ fontSize: 16 }}>{plural(p.points, "punto", "puntos")}</Text>
            </View>
          ))}
        </View>
        <Footer doc={doc} />
      </Page>
      <Page size="A4" style={s.page}>
        <Text style={{ ...s.title, marginBottom: 20 }}>Tabla completa</Text>
        {doc.table.map((r, i) => (
          <Row key={i} rank={`${r.rank}.º`} name={r.name} points={String(r.points)} />
        ))}
        {doc.out.map((r, i) => (
          <Row key={i} rank="—" name={`${r.name} · ${r.label}`} points={r.points === null ? "" : String(r.points)} />
        ))}
        <Footer doc={doc} />
      </Page>
      {doc.people.length ? <PeoplePage doc={doc} /> : null}
      {doc.numbers.length ? <NumbersPage doc={doc} /> : null}
    </Document>
  );
}

/** Los nombres que escribió la gente, listos para imprimir. */
const toPrint = (doc: ResultsDocument): ResultsDocument => ({
  group: printable(doc.group, "Grupo"),
  season: printable(doc.season, "Temporada"),
  awards: doc.awards.map((a) => ({ ...a, winners: a.winners.map((w) => printable(w)), runnersUp: a.runnersUp.map((r) => ({ ...r, names: r.names.map((n) => printable(n)) })) })),
  podium: doc.podium.map((r) => ({ ...r, name: printable(r.name) })),
  table: doc.table.map((r) => ({ ...r, name: printable(r.name) })),
  out: doc.out.map((r) => ({ ...r, name: printable(r.name) })),
  dates: doc.dates,
  // El nombre de una actividad lo puede haber escrito alguien.
  numbers: doc.numbers.map((n) => ({ ...n, value: printable(n.value, "Otra") })),
  people: doc.people.map((p) => ({ ...p, name: printable(p.name) })),
});

export function renderResultsPdf(doc: ResultsDocument): Promise<Buffer> {
  return renderToBuffer(<ResultsPdf doc={toPrint(doc)} />);
}
