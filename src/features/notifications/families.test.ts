import { expect, it } from "vitest";
import { digestSaved, notificationFamilies, shownChannels } from "./families";

it("agrupa en el orden de cada familia y no muestra familias vacías", () => {
  const out = notificationFamilies([{ type: "rank_overtaken" }, { type: "new_follower" }, { type: "friend_workout" }]);
  expect(out.map((f) => [f.title, f.rows.map((r) => r.type)])).toEqual([
    ["Tus amigos", ["friend_workout", "new_follower"]],
    ["Para vos", ["rank_overtaken"]],
  ]);
});

it("un tipo sin familia aparece igual, en la última", () => {
  const out = notificationFamilies([{ type: "algo_nuevo" }]);
  expect(out).toEqual([{ title: "Para vos", rows: [{ type: "algo_nuevo" }] }]);
});

it("los siete tipos nuevos tienen familia", () => {
  const types = ["season_rules_changed", "season_closed_early", "group_owner_changed", "season_results_pending", "week_last_day", "season_days_left", "rival_close"];
  const out = notificationFamilies(types.map((type) => ({ type })));
  expect(out.find((f) => f.title === "Para vos")!.rows.map((r) => r.type)).toEqual(["rival_close", "week_last_day"]);
  expect(out.flatMap((f) => f.rows)).toHaveLength(7);
});

it("apagar la app apaga lo que se ve en los otros canales", () => {
  expect(shownChannels({ inApp: false, push: true, email: true })).toEqual({ inApp: false, push: false, email: false });
  expect(shownChannels({ inApp: true, push: true, email: false })).toEqual({ inApp: true, push: true, email: false });
});

it("con el mail apagado no promete mandar el resumen", () => {
  expect(digestSaved(true, true)).toBe("Te mandamos el resumen los lunes");
  expect(digestSaved(false, true)).toBe("No te mandamos más el resumen");
  expect(digestSaved(true, false)).toBe("Guardado. Te llega cuando activemos los mails.");
  expect(digestSaved(false, false)).toBe("Guardado. No te lo vamos a mandar.");
});
