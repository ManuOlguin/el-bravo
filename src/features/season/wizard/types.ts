import type { EditableSeason } from "../types";
import type { FormErrors, SeasonFormState } from "../season-form-state";

export type StepProps = { state: SeasonFormState; errors: FormErrors; onChange(next: SeasonFormState): void; /** La que se edita, como está guardada. */ season?: EditableSeason };
