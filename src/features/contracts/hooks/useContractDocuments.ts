import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { ContractFile } from "@scw/contracts";
import { patchContract, uploadContractFile } from "../api";
import { FILE_MAX_BYTES, MAX_APPENDICES, fileKindOf } from "../lib/uploadDraft";
import type { Contract, DocumentRef } from "../types";

/** What the document section edits (CodeCash `DraftInput`, its document part). */
export interface DocumentInput {
  documentBody: string;
  file: ContractFile;
  appendixNames: string[];
}

const noFile: ContractFile = { name: "", sizeBytes: 0, kind: "PDF" };
const fileOf = (ref: DocumentRef | null | undefined): ContractFile =>
  ref ? { name: ref.name, sizeBytes: ref.size, kind: ref.kind } : noFile;

/**
 * The document part of CodeCash's `useContractUploadForm`: the contract's own text, the contract
 * file and its appendices, checked as on CodeCash (PDF or DOCX, 20 MB, 20 appendices). Files wait
 * until the terms are saved, then go to signing (`POST /documents`, TV3) and the draft keeps their
 * references (`PATCH /contracts/{id}` with `document`, `appendices`), as CodeCash uploaded them
 * after saving the draft. The BTL builds the contract PDF only once both parties agreed, so the
 * sample generation is not offered on a draft.
 */
export function useContractDocuments(contract?: Contract) {
  const [value, setValue] = useState<DocumentInput>(() => ({
    documentBody: contract?.documentBody ?? "",
    file: fileOf(contract?.document),
    appendixNames: (contract?.appendices ?? []).map((ref) => ref.name),
  }));
  const [fileError, setFileError] = useState<"type" | "size" | null>(null);
  const [appendixError, setAppendixError] = useState(false);
  const [touched] = useState(false);
  const pendingFile = useRef<File | null>(null);
  const pendingAppendices = useRef<File[]>([]);
  const documentStale = false;
  const set = <K extends keyof DocumentInput>(key: K, next: DocumentInput[K]) =>
    setValue((current) => ({ ...current, [key]: next }));
  // The draft as loaded, or as saved at a new version, unless files still wait to be uploaded.
  useEffect(() => {
    if (!contract || pendingFile.current || pendingAppendices.current.length)
      return;
    setValue({
      documentBody: contract.documentBody ?? "",
      file: fileOf(contract.document),
      appendixNames: (contract.appendices ?? []).map((ref) => ref.name),
    });
    // Only a newly loaded or saved version refills the section.
  }, [contract?.id, contract?.version]);

  function onReplaceFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) chooseFile(chosen);
  }

  /** The contract file, picked here or read from on step 1 ("Đọc từ file hợp đồng"). */
  function chooseFile(chosen: File) {
    const kind = fileKindOf(chosen.name);
    if (!kind) return setFileError("type");
    if (chosen.size > FILE_MAX_BYTES) return setFileError("size");
    setFileError(null);
    pendingFile.current = chosen;
    set("file", {
      name: chosen.name,
      sizeBytes: chosen.size,
      kind,
    } satisfies ContractFile);
  }

  function onAddAppendix(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (
      files.some(
        (file) =>
          !fileKindOf(file.name) ||
          file.size === 0 ||
          file.size > FILE_MAX_BYTES,
      ) ||
      value.appendixNames.length + files.length > MAX_APPENDICES
    ) {
      setAppendixError(true);
      return;
    }
    setAppendixError(false);
    const additions = files.filter(
      (file, index) =>
        !value.appendixNames.includes(file.name) &&
        files.findIndex((other) => other.name === file.name) === index,
    );
    pendingAppendices.current.push(...additions);
    set("appendixNames", [
      ...value.appendixNames,
      ...additions.map((file) => file.name),
    ]);
  }

  function removeAppendix(name: string) {
    pendingAppendices.current = pendingAppendices.current.filter(
      (file) => file.name !== name,
    );
    set(
      "appendixNames",
      value.appendixNames.filter((existing) => existing !== name),
    );
  }

  /**
   * After the terms are saved: uploads the files chosen since, and records on the draft the file
   * and the appendices as they now stand (removed ones dropped). Returns the draft as saved.
   */
  async function upload(saved: Contract): Promise<Contract> {
    const kept = (saved.appendices ?? []).filter((ref) =>
      value.appendixNames.includes(ref.name),
    );
    const removed = kept.length !== (saved.appendices ?? []).length;
    if (!pendingFile.current && !pendingAppendices.current.length && !removed)
      return saved;
    const document = pendingFile.current
      ? await uploadContractFile(saved.id, pendingFile.current, "PRIMARY")
      : (saved.document ?? null);
    const added: DocumentRef[] = [];
    for (const file of pendingAppendices.current)
      added.push(await uploadContractFile(saved.id, file, "APPENDIX"));
    const updated = await patchContract(saved.id, saved.version, {
      document,
      appendices: [...kept, ...added],
    });
    pendingFile.current = null;
    pendingAppendices.current = [];
    return updated;
  }

  return {
    value,
    set,
    touched,
    fileError,
    appendixError,
    documentStale,
    pendingFile,
    chooseFile,
    onReplaceFile,
    onAddAppendix,
    removeAppendix,
    upload,
  };
}

export type ContractDocumentsState = ReturnType<typeof useContractDocuments>;
