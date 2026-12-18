import { computed, inject, useId } from 'vue';
import type { ComputedRef, InjectionKey } from 'vue';

// GField hands its id, help/error ids and error state to the control inside it, so the label,
// help and error are tied to the control without wiring them by hand on every screen.
export interface FieldContext {
  id: string;
  describedBy: ComputedRef<string | undefined>;
  invalid: ComputedRef<boolean>;
}

export const FIELD_CONTEXT: InjectionKey<FieldContext> = Symbol('g-field');

export function useFieldControl(ownId: () => string | undefined) {
  const field = inject(FIELD_CONTEXT, undefined);
  const fallback = useId();
  return {
    id: computed(() => ownId() ?? field?.id ?? fallback),
    describedBy: computed(() => field?.describedBy.value),
    invalid: computed(() => field?.invalid.value ?? false),
  };
}
