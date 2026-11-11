import type { MeasureType, CatalogMuscle } from "@/src/features/exercises/types";

export type { CurationGroupView, CurationMemberView } from "@/src/server/curation/groups";
export type { CurationSuggestion, SuggestionView } from "@/src/server/curation/analyze";
export type CatalogOption = { id: string; name: string; measureType: MeasureType };
export type MuscleOption = CatalogMuscle;
