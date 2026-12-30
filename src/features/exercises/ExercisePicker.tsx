"use client";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Chip, EmptyState, Icon, SearchInput, Skeleton } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { CreateExerciseSheet } from "./CreateExerciseSheet";
import { EquipmentSheet } from "./EquipmentSheet";
import { ExerciseRow } from "./ExerciseRow";
import { addLabel } from "./picker-text";
import { PickerLayer } from "./PickerLayer";
import { recent } from "./recent";
import { normalize, searchExercises } from "./search";
import { EQUIPMENT_LABEL, GROUP_KEYS, GROUP_LABEL, type CatalogEntry, type Equipment, type ExerciseSummary } from "./types";
import { useExerciseCatalog } from "./useExerciseCatalog";

export type ExercisePickerProps = {
  open: boolean;
  onClose(): void;
  /** Se llama al confirmar (tocar una fila sin `multiple`, o "Agregar N ejercicios"); después el selector llama a `onClose()`. */
  onConfirm(exercises: ExerciseSummary[]): void;
  multiple?: boolean;
  title?: string;
  /** Ids que ya están en la lista: la fila lo dice y se pueden sumar otra vez. */
  inUse?: string[];
  /** "En lugar de X", al cambiar un ejercicio. */
  detail?: string;
};

const toSummary = (e: CatalogEntry): ExerciseSummary => ({
  id: e.id,
  name: e.name,
  nameEn: e.nameEn,
  measureType: e.measureType,
  equipment: e.equipment,
  tracksWeight: e.tracksWeight,
  primaryGroupKey: e.primaryGroupKey,
  mediaUrl: e.mediaUrl,
});

const letterOf = (e: CatalogEntry) => normalize(e.name).charAt(0).toUpperCase() || "#";

/** Selector de ejercicios a pantalla entera: búsqueda tolerante, filtros por músculo y equipo, usados hace poco y crear. */
export function ExercisePicker({ open, onClose, title, multiple = false, detail, ...rest }: ExercisePickerProps) {
  return (
    <PickerLayer open={open} onClose={onClose} title={title ?? (multiple ? "Agregar ejercicios" : "Elegí un ejercicio")} detail={detail}>
      <PickerBody onClose={onClose} multiple={multiple} {...rest} />
    </PickerLayer>
  );
}

function PickerBody({ onClose, onConfirm, multiple, inUse }: Omit<ExercisePickerProps, "open" | "title" | "detail">) {
  const { catalog, loading, error, refresh } = useExerciseCatalog();
  const [query, setQuery] = useState("");
  const [groupKey, setGroupKey] = useState<string | undefined>();
  const [equipment, setEquipment] = useState<Equipment | undefined>();
  const [selected, setSelected] = useState<CatalogEntry[]>([]);
  const [sheet, setSheet] = useState<"equipment" | "create" | null>(null);
  const [recentIds] = useState(() => recent.get());
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => searchExercises(catalog, deferredQuery, { groupKey, equipment }), [catalog, deferredQuery, groupKey, equipment]);
  const browsing = normalize(deferredQuery) === "";
  const filtering = !browsing || !!groupKey || !!equipment;
  const byId = useMemo(() => new Map(catalog.map((e) => [e.id, e])), [catalog]);
  const recentEntries = filtering ? [] : recentIds.map((id) => byId.get(id)).filter((e): e is CatalogEntry => !!e);

  // El que sale de "Crear ejercicio" se muestra arriba de todo: en la lista quedaría en su letra, lejos de la vista.
  const [fromCreate, setFromCreate] = useState<{ id: string; existed: boolean } | null>(null);
  const created = filtering || !fromCreate ? undefined : byId.get(fromCreate.id);
  const listRef = useRef<HTMLDivElement>(null);
  const createdRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!fromCreate || sheet) return;
    listRef.current?.scrollTo({ top: 0 });
    createdRef.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [fromCreate, sheet]);

  const clearFilters = () => {
    setQuery("");
    setGroupKey(undefined);
    setEquipment(undefined);
  };

  const confirm = (list: CatalogEntry[]) => {
    if (list.length === 0) return;
    recent.push(list.map((e) => e.id));
    onConfirm(list.map(toSummary));
    onClose();
  };

  const select = (e: CatalogEntry) => {
    if (!multiple) return confirm([e]);
    setSelected((s) => (s.some((x) => x.id === e.id) ? s.filter((x) => x.id !== e.id) : [...s, e]));
  };

  const trimmed = query.trim();
  const row = (e: CatalogEntry) => (
    <ExerciseRow
      key={e.id}
      exercise={e}
      selected={selected.some((s) => s.id === e.id)}
      note={inUse?.includes(e.id) ? (multiple ? "Ya está, sumar otra vez" : "Ya está en la lista") : undefined}
      onSelect={select}
    />
  );
  const rowsClass = "mt-2.5 grid grid-cols-1 gap-2";
  const createButton = (
    <Button variant="secondary" fullWidth icon="plus" onClick={() => setSheet("create")}>
      Crear ejercicio
    </Button>
  );

  return (
    <>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <div className="grid grid-cols-1 gap-3">
          <SearchInput label="Buscar ejercicio" placeholder="Buscar por nombre" value={query} onChange={setQuery} />
          <div role="group" aria-label="Músculo" className="flex flex-wrap gap-2">
            {GROUP_KEYS.map((g) => (
              <Chip key={g} selected={groupKey === g} onClick={() => setGroupKey(groupKey === g ? undefined : g)}>
                {GROUP_LABEL[g]}
              </Chip>
            ))}
            <Chip selected={!!equipment} onClick={() => setSheet("equipment")}>
              {equipment ? EQUIPMENT_LABEL[equipment] : "Equipo"}
              <Icon name="chevron-down" size={16} />
            </Chip>
          </div>

          {loading ? (
            <Card tone="green" className="px-2.5">
              <div className="grid grid-cols-1 gap-2" aria-busy="true">
                {Array.from({ length: 7 }, (_, i) => (
                  <Skeleton key={i} className="h-15 rounded-2xl" />
                ))}
              </div>
              <span className="sr-only">Cargando ejercicios</span>
            </Card>
          ) : error ? (
            <EmptyState
              tone="green"
              pose="search"
              as="h2"
              title="No pudimos cargar los ejercicios"
              description="Revisá tu conexión."
              action={
                <Button variant="secondary" fullWidth onClick={refresh}>
                  Reintentar
                </Button>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              tone="green"
              pose="search"
              as="h2"
              title={trimmed ? `No encontramos «${trimmed}»` : "Nada con ese filtro"}
              description="Probá con otra palabra o crealo vos."
              action={
                <>
                  {createButton}
                  {groupKey || equipment ? (
                    <Button variant="plain" fullWidth onClick={clearFilters}>
                      Ver todos
                    </Button>
                  ) : null}
                </>
              }
            />
          ) : (
            <>
              {created ? (
                <Card as="section" tone="green" title={fromCreate?.existed ? "Ya existía" : "Recién creado"} className="px-2.5">
                  <ul ref={createdRef} className={rowsClass}>
                    {row(created)}
                  </ul>
                </Card>
              ) : null}
              {recentEntries.length > 0 ? (
                <Card as="section" tone="green" title="Usados hace poco" className="px-2.5">
                  <ul className={rowsClass}>{recentEntries.map(row)}</ul>
                </Card>
              ) : null}
              <Card as="section" tone="green" title={filtering ? plural(results.length, "ejercicio", "ejercicios") : "Todos"} className="px-2.5">
                <ul className={rowsClass}>
                  {/* Sin buscar, separados por letra. Los de "hace poco" también están acá, en su letra. */}
                  {results.map((e, i) => (
                    <Fragment key={e.id}>
                      {browsing && (i === 0 || letterOf(results[i - 1]) !== letterOf(e)) ? (
                        <li role="presentation" className="px-1.5 pt-1.5 font-title text-ui-md">
                          {letterOf(e)}
                        </li>
                      ) : null}
                      {row(e)}
                    </Fragment>
                  ))}
                </ul>
              </Card>
              {createButton}
            </>
          )}
        </div>
        <p className="sr-only" aria-live="polite">
          {loading || error ? "" : plural(results.length, "ejercicio", "ejercicios")}
        </p>
      </div>

      {selected.length > 0 ? (
        <div className="shrink-0 rounded-t-sheet bg-surface-1 px-4 pt-3 pb-safe">
          <Button size="lg" fullWidth className="mb-2" onClick={() => confirm(selected)}>
            {addLabel(selected.length)}
          </Button>
        </div>
      ) : null}

      <EquipmentSheet open={sheet === "equipment"} onClose={() => setSheet(null)} value={equipment} onChange={setEquipment} />
      <CreateExerciseSheet
        open={sheet === "create"}
        onClose={() => setSheet(null)}
        initialName={trimmed}
        onCreated={(ex, existed) => {
          clearFilters();
          if (!multiple) return confirm([ex]);
          setSelected((s) => (s.some((x) => x.id === ex.id) ? s : [...s, ex]));
          setFromCreate({ id: ex.id, existed });
        }}
      />
    </>
  );
}
