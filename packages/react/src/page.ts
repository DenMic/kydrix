export type PageOptions = {
  /** Canonical name of the page in the lexicon. */
  readonly name: string;
  /** The requirements this page belongs to. */
  readonly implements: readonly string[];
  /** The codes of the roles in the lexicon. They are declared here, not enforced. */
  readonly roles: readonly string[];
};

/** A function component. React Router passes its props, so their type is not known here. */
type Component = (props: never) => unknown;

/** Declares that a component is a page of the lexicon. The component itself does not change. */
export function page<C extends Component>(
  component: C,
  options: PageOptions,
): C & { readonly page: PageOptions } {
  return Object.assign(component, { page: options });
}
