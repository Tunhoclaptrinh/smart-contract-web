import "../registerLocales";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { CheckOutlined } from "@ant-design/icons";
import { confirmationOf } from "../lib/review";
import type { Contract, Party } from "../types";
import styles from "./AgreementStrip.module.css";

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];
/** States in which the parties are asked to confirm, or have agreed. */
const UNDER_REVIEW = new Set(["IN_REVIEW", "AGREED", "SIGNING", "ACTIVE"]);

/**
 * The two parties of the contract and whether each confirmed the terms shown (BR-A08): the line
 * between them fills from each side that confirmed, and is whole once they agreed.
 */
export function AgreementStrip({
  contract,
}: {
  contract: Pick<
    Contract,
    "state" | "version" | "confirmations" | "organizationId" | "supplierId"
  >;
}) {
  const { t } = useTranslation("contracts");
  const agreed =
    contract.state !== "IN_REVIEW" && UNDER_REVIEW.has(contract.state);
  const confirmed = (party: Party) =>
    agreed || !!confirmationOf(contract, party);
  const company = {
    BUYER: contract.organizationId,
    SUPPLIER: contract.supplierId,
  };
  const status = (party: Party) => {
    if (confirmed(party))
      return t("review.agreement.confirmed", { version: contract.version });
    return UNDER_REVIEW.has(contract.state)
      ? t("review.agreement.waiting")
      : t("review.agreement.notSent");
  };
  const fill = {
    "--left": confirmed("BUYER") ? "50%" : "0%",
    "--right": confirmed("SUPPLIER") ? "50%" : "100%",
  } as CSSProperties;

  return (
    <section
      className={[styles.strip, agreed ? styles.agreed : ""].join(" ")}
      aria-label={t("review.agreement.title")}
      data-testid="agreement"
    >
      {PARTIES.map((party, index) => (
        <div
          key={party}
          className={[
            styles.party,
            index === 0 ? styles.left : styles.right,
            confirmed(party) ? styles.confirmed : "",
          ].join(" ")}
          data-testid={`agreement-${party}`}
        >
          {/* Before review the marks count the steps ahead, not two empty circles. */}
          <span className={styles.mark} aria-hidden>
            {confirmed(party) ? (
              <CheckOutlined />
            ) : UNDER_REVIEW.has(contract.state) ? null : (
              index + 1
            )}
          </span>
          <span>
            <span className={styles.name}>
              {t(`review.agreement.${party}`)} ({company[party]})
            </span>
            <br />
            <span className={styles.status}>{status(party)}</span>
          </span>
        </div>
      ))}
      <span className={styles.bridge} style={fill} aria-hidden />
      <p className={styles.note}>
        {agreed
          ? t("review.agreement.agreed", { version: contract.version })
          : UNDER_REVIEW.has(contract.state)
            ? t("review.agreement.hint")
            : t("review.agreement.draftHint")}
      </p>
    </section>
  );
}
