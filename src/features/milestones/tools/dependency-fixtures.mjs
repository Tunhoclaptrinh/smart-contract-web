/** Read-only samples for TV3 and TV5 screens in the isolated visual server. */
export const contractFile = {
  document: {
    id: "mock-contract",
    name: "TV3-hop-dong-mau.pdf",
    simulated: true,
  },
  pages: [{ pageNo: 1, width: 595, height: 842 }],
  marks: [],
};

const documentLines = [
  "TV3 - TAI LIEU MAU",
  "HOP DONG CUNG CAP MAY CHU",
  "Hop dong demo c-1 - BTL Smart Contract Workflow",
  "Ben mua: Nova An Business JSC",
  "Ben ban: Phu Minh Technology JSC",
  "Tai lieu nay chi dung de thu giao dien.",
];

export function fixtureDocumentImage() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842">
  <rect width="595" height="842" fill="#fff"/>
  ${documentLines
    .map(
      (line, index) =>
        `<text x="44" y="${82 + index * 33}" font-family="sans-serif" font-size="${index === 1 ? 22 : 15}" fill="#172438">${line}</text>`,
    )
    .join("")}
</svg>`;
}

export function fixtureDocumentPdf() {
  const stream = documentLines
    .map(
      (line, index) =>
        `BT /F1 ${index === 1 ? 22 : 15} Tf 44 ${760 - index * 33} Td (${line}) Tj ET`,
    )
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

export function fixturePaymentOrder(decision) {
  return {
    id: "mock-payment-001",
    version: 1,
    createdAt: decision.evaluatedAt,
    updatedAt: decision.evaluatedAt,
    organizationId: "B010",
    createdBy: "u-tv4-mock",
    members: [{ userId: "u-tv4-mock", side: "BUYER", duty: "APPROVER" }],
    contractId: decision.contractId,
    milestoneId: decision.milestoneId,
    amountVnd: decision.amounts.payableVnd,
    decision: {
      evaluationId: decision.evaluationId,
      decision: decision.decision,
      decisionSha256: decision.reproducibility.decisionSha256,
    },
    status: "APPROVED",
  };
}
