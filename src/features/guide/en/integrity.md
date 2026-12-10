# Integrity checks

Sign in as an auditor and open [Integrity check](/integrity). Select **Run again** to fetch a fresh result. Each card shows sealed and older records, the head hash, and the first discrepancy if present.

## Copy and compare

1. In the [Audit journal](/audit/entries), filter by source and select **View details**. The **record hash** is the SHA-256 fingerprint of an audit entry. The **previous hash** links to the prior entry in the same chain.
2. Use the copy button next to a hash. It copies all 64 hex characters. Keep the **source, sequence and hash type** with a saved or shared value so the recipient can open the corresponding field.
3. Select **Compare**, paste the reference and select **Compare hashes**. This checks whether the values match and reports an invalid format. To verify the chain and anchor signatures, an auditor selects **Run again**.
4. In **Chain head details** and **Recorded anchors**, compare values at the same source and sequence. The current head can advance after an anchor is recorded.

## External document verification

A partner with a signed PDF opens the Signing team's [Public verification](/public/verify). They can select the PDF or paste the **signed PDF's SHA-256 digest**. Audit journal and integrity hashes refer to audit records. Share the file hash from the signing record with the partner.
