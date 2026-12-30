import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { FIXED_COLORS } from "@/src/lib/fixed-colors";
import { plural } from "@/src/lib/plural";
import type { ResultsDocument } from "../results";
import { clip, clipWords, fitNames } from "./fit";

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
  cut: { width: "100%", borderWidth: 2, borderStyle: "dashed", borderColor: INK, borderRadius: 14, paddingVertical: 64, paddingHorizontal: 24, alignItems: "center", textAlign: "center" },
  title: { fontSize: 34, fontWeight: 800, textAlign: "center" },
  row: { flexDirection: "row", paddingVertical: 5, fontSize: 13 },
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
        <Text style={{ fontSize: 12, marginTop: 24 }}>Recortá por la línea punteada.</Text>
      </View>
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
    </Document>
  );
}

/** Los nombres que escribió la gente, listos para imprimir. */
const toPrint = (doc: ResultsDocument): ResultsDocument => ({
  group: printable(doc.group, "Grupo"),
  season: printable(doc.season, "Temporada"),
  awards: doc.awards.map((a) => ({ ...a, winners: a.winners.map((w) => printable(w)) })),
  podium: doc.podium.map((r) => ({ ...r, name: printable(r.name) })),
  table: doc.table.map((r) => ({ ...r, name: printable(r.name) })),
  out: doc.out.map((r) => ({ ...r, name: printable(r.name) })),
});

export function renderResultsPdf(doc: ResultsDocument): Promise<Buffer> {
  return renderToBuffer(<ResultsPdf doc={toPrint(doc)} />);
}
