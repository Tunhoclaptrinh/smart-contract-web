/** Display labels only: signed contract titles, snapshots and PDF bytes stay intact. */
export const DEMO_CONTRACT_TITLES = [
  "Hợp đồng cung cấp thiết bị văn phòng",
  "Hợp đồng cung cấp máy tính và phụ kiện",
  "Hợp đồng cung cấp thiết bị mạng",
  "Hợp đồng cung cấp máy chủ",
  "Hợp đồng cung cấp thiết bị lưu trữ",
  "Hợp đồng cung cấp máy in và vật tư",
  "Hợp đồng cung cấp thiết bị hội nghị",
  "Hợp đồng cung cấp linh kiện công nghệ",
  "Hợp đồng cung cấp thiết bị an ninh",
  "Hợp đồng cung cấp thiết bị điện",
] as const;

export function demoContractTitle(title: string, contractId: string): string {
  if (
    !/^Newman TV3 [a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      title,
    )
  )
    return title;
  const sequence = /-(\d+)$/.exec(contractId)?.[1];
  if (!sequence) return title;
  return (
    DEMO_CONTRACT_TITLES[
      (Number(sequence) - 1) % DEMO_CONTRACT_TITLES.length
    ] ?? title
  );
}
