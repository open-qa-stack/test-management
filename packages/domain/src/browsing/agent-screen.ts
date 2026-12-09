/**
 * What a person who follows a session is told of the pages its agents drive: each event rrweb records of the page of
 * an application, in the generation of its document, from 1; then the end of the run, after which nothing comes. A
 * session another process runs, such as one the command line started, is told `elsewhere` alone: its pages are not
 * seen here.
 */
export type AgentScreenEvent =
  | { readonly kind: "page"; readonly application: string; readonly generation: number; readonly event: unknown }
  | { readonly kind: "ended" }
  | { readonly kind: "elsewhere" };
