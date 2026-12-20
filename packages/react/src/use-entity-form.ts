import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { missingFields, type FormSchema } from "./missing-fields.js";

export type EntityForm = {
  /** To spread on the form. */
  readonly props: {
    readonly ref: RefObject<HTMLFormElement | null>;
    readonly onInput: () => void;
    /** The messages come from the entity, not from the browser. */
    readonly noValidate: true;
  };
  /**
   * True when every required field has a value. Without JavaScript it stays true, so the form can
   * still be sent and the server checks it.
   */
  readonly isComplete: boolean;
};

/** Follows a form while the user fills it in. The server still checks every value. */
export function useEntityForm(entity: FormSchema): EntityForm {
  const ref = useRef<HTMLFormElement>(null);
  const [isComplete, setIsComplete] = useState(true);
  const onInput = useCallback(() => {
    if (ref.current === null) return;
    setIsComplete(missingFields(entity, new FormData(ref.current)).length === 0);
  }, [entity]);
  useEffect(onInput, [onInput]);
  return { props: { ref, onInput, noValidate: true }, isComplete };
}
