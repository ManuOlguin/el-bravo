import { GROUP_KEYS, GROUP_LABEL, type CatalogMuscle } from "./types";

/** Los músculos dentro de un `<select>`, por grupo. */
export function MuscleOptions({ muscles }: { muscles: CatalogMuscle[] }) {
  return GROUP_KEYS.map((g) => {
    const list = muscles.filter((m) => m.groupKey === g);
    return list.length ? (
      <optgroup key={g} label={GROUP_LABEL[g]}>
        {list.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </optgroup>
    ) : null;
  });
}
