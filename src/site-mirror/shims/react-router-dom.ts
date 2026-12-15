/**
 * Site mirror shim: the real react-router-dom, except that useParams returns
 * the municipality the mirror wrapper picked instead of Validate's own URL.
 */
import { useParams as useRouterParams } from "react-router-dom";
import { useSiteMirror } from "./mirror-context";

export * from "react-router-dom";

export function useParams<
  T extends Record<string, string | undefined> = Record<
    string,
    string | undefined
  >,
>(): Readonly<Partial<T>> {
  const mirror = useSiteMirror();
  const routerParams = useRouterParams();
  return (mirror?.params ?? routerParams) as Readonly<Partial<T>>;
}
