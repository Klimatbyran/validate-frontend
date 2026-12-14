import type { NewMunicipalitySource } from "@/tabs/climate-pipeline/hooks/useMunicipalitySources";

/** What an upload with a picked municipality is: the municipality's plan
 * (a version of it) or a companion document such as a handlingsplan. */
export type UploadDocumentKind = "plan" | "companion";

export interface UploadDocumentChoice {
  kind: UploadDocumentKind;
  /** Free text from the year field; ignored unless it's a whole year. */
  year: string;
  /** Companion title; empty means "use the file name". */
  title: string;
}

/** "Handlingsplan för energi och klimat.pdf" or a url's last path segment,
 * without the extension -- the companion title when none was typed. */
export function documentBaseName(fileNameOrUrl: string): string {
  let name = fileNameOrUrl;
  try {
    const url = new URL(fileNameOrUrl);
    const segments = url.pathname.split("/").filter(Boolean);
    name =
      segments.length > 0
        ? decodeURIComponent(segments[segments.length - 1]!)
        : url.host;
  } catch {
    // Not a url: a plain file name.
  }
  return name.replace(/\.[a-z0-9]{2,5}$/i, "").trim() || fileNameOrUrl;
}

/** The registry row an upload creates. A plan stays an untitled row (as
 * before: it only marks the upload as this municipality's, so the run is
 * approved automatically); a companion gets a title, since that's what
 * tells it apart from the plan. With several files and one typed title,
 * each file's name is added so titles stay unique per municipality. */
export function registryRowForUpload(
  municipality: string,
  url: string,
  fileNameOrUrl: string,
  choice: UploadDocumentChoice,
  fileCount: number,
): NewMunicipalitySource {
  const year = /^\d{4}$/.test(choice.year.trim())
    ? Number(choice.year.trim())
    : null;
  const row: NewMunicipalitySource = {
    municipality,
    url,
    ...(year !== null ? { adoptedYear: year } : {}),
  };
  if (choice.kind === "plan") return row;
  const base = documentBaseName(fileNameOrUrl);
  const typed = choice.title.trim();
  const documentTitle = !typed
    ? base
    : fileCount > 1
      ? `${typed} – ${base}`
      : typed;
  return { ...row, source: "companion", documentTitle };
}
