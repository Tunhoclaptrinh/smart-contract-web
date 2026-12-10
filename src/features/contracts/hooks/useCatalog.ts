import "../registerLocales";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { listContractTypes, listEvidenceTypes } from "../api";
import { EVENT_SIDE, isEvaluated } from "../lib/members";
import type { ContractTypeRow, EvidenceTypeRow, Party } from "../types";

/** Types change only when the administrator edits them. */
const STALE_MS = 5 * 60 * 1000;

/**
 * Every screen names a type by `domain:contractType.<code>`. The four Data Pack types have
 * translations; a type the administrator added has only the name it was given, so that name is
 * registered under its code, in every language, the first time the list is read.
 */
function useRegisterNames(rows: ContractTypeRow[] | undefined) {
  const { i18n } = useTranslation();
  // During render, not in an effect: the children drawn in this same render already read them.
  useMemo(() => {
    if (!rows) return;
    for (const row of rows)
      for (const language of i18n.languages ?? [i18n.language])
        if (
          !i18n.exists(`contractType.${row.code}`, {
            ns: "domain",
            lng: language,
          })
        )
          i18n.addResource(
            language,
            "domain",
            `contractType.${row.code}`,
            row.name,
          );
  }, [rows, i18n]);
}

/**
 * The contract types (`GET /templates/contract-types`): the active ones for drafting, every one
 * for the administration. `nameOf` gives the label of a code, translated when it has one.
 */
export function useContractTypes(includeInactive = false) {
  const { t: td } = useTranslation("domain");
  const query = useQuery({
    queryKey: ["contract-types", includeInactive],
    queryFn: () => listContractTypes(includeInactive),
    staleTime: STALE_MS,
    retry: false,
  });
  const rows = query.data?.contractTypes;
  useRegisterNames(rows);
  const nameOf = (code: string) => {
    const label = td(`contractType.${code}`, { defaultValue: "" });
    return label || rows?.find((row) => row.code === code)?.name || code;
  };
  return { query, types: rows ?? [], nameOf };
}

/**
 * Every screen names a document by `domain:eventType.<code>`. The catalogue's names are the
 * administrator's (Vietnamese): they replace the Vietnamese label, and stand in for the others
 * only where a code has none (a document added later).
 */
function useRegisterEvidence(rows: EvidenceTypeRow[] | undefined) {
  const { i18n } = useTranslation();
  useMemo(() => {
    if (!rows) return;
    for (const row of rows)
      for (const language of i18n.languages ?? [i18n.language])
        if (
          language.startsWith("vi") ||
          !i18n.exists(`eventType.${row.type}`, { ns: "domain", lng: language })
        )
          i18n.addResource(
            language,
            "domain",
            `eventType.${row.type}`,
            row.name,
          );
  }, [rows, i18n]);
}

/**
 * The document types (`GET /templates/evidence-types`): `options(party?)` for a select (the active
 * ones, of a party when given, plus `keep`: those already chosen, even retired), `sideOf` the
 * party that submits a code (BR-A06), `nameOf` its label.
 */
export function useEvidenceTypes(includeInactive = false) {
  const { t: td } = useTranslation("domain");
  const { t } = useTranslation("contracts");
  const query = useQuery({
    queryKey: ["contract-evidence-types", includeInactive],
    queryFn: () => listEvidenceTypes(includeInactive),
    staleTime: STALE_MS,
    retry: false,
  });
  const rows = query.data?.evidenceTypes;
  useRegisterEvidence(rows);
  // Until the catalogue answers, the Data Pack documents keep every screen usable.
  const known: { type: string; side: Party; active: boolean }[] =
    rows ??
    Object.entries(EVENT_SIDE).map(([type, side]) => ({
      type,
      side,
      active: true,
    }));
  const nameOf = (code: string) =>
    td(`eventType.${code}`, {
      defaultValue: rows?.find((row) => row.type === code)?.name ?? code,
    });
  const sideOf = (code: string): Party | undefined =>
    known.find((row) => row.type === code)?.side ??
    (EVENT_SIDE[code] as Party | undefined);
  const options = (party?: Party, keep: string[] = []) =>
    known
      .filter(
        (row) =>
          (row.active || keep.includes(row.type)) &&
          (!party || row.side === party),
      )
      .map((row) => ({
        value: row.type,
        // A document execution and the decision engine do not know yet holds the milestone.
        label: isEvaluated(row.type)
          ? nameOf(row.type)
          : `${nameOf(row.type)} · ${t("catalog.evidenceTypes.notEvaluated")}`,
      }));
  return { query, rows: rows ?? [], options, sideOf, nameOf };
}
