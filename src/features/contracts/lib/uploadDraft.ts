import type { ContractFileKind } from "@scw/contracts";

/** The largest contract file or appendix signing stores (BR-A11), as on CodeCash. */
export const FILE_MAX_BYTES = 20 * 1024 * 1024;
export const BYTES_PER_MB = 1024 * 1024;
export const MAX_APPENDICES = 20;
export const TITLE_MAX_LENGTH = 250;

export function fileKindOf(fileName: string): ContractFileKind | null {
  const extension = fileName.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return "PDF";
  if (extension === "docx") return "DOCX";
  return null;
}

/**
 * The contract's own text with the variables of the hint filled in (`{{title}}`, `{{buyer}}`,
 * `{{supplier}}`, `{{valueVnd}}`, `{{startDate}}`, `{{endDate}}`); an unknown name stays as typed.
 */
export function fillDocumentBody(
  body: string,
  values: Record<string, string | undefined>,
): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) =>
    values[name] ? values[name] : match,
  );
}
