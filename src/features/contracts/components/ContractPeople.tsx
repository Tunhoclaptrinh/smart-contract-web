import { useTranslation } from "react-i18next";
import { Empty, List, Space, Typography } from "antd";
import { toMemberRows } from "../lib/members";
import type { Contract } from "../types";
import { StepSection } from "./StepSection";

/** Who works on the contract, with the milestones each executes or approves, and who signs. */
export function ContractPeople({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const duties = (executes: number[], approves: number[]) =>
    [
      executes.length
        ? t("review.people.executes", { list: executes.join(", ") })
        : null,
      approves.length
        ? t("review.people.approves", { list: approves.join(", ") })
        : null,
    ]
      .filter(Boolean)
      .join("; ") || t("review.people.noDuty");

  return (
    <StepSection title={t("review.people.title")}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <List
          size="small"
          header={
            <Typography.Text strong>
              {t("review.people.members")}
            </Typography.Text>
          }
          dataSource={toMemberRows(contract.members)}
          renderItem={(row) => (
            <List.Item data-testid="review-member">
              <List.Item.Meta
                title={`${row.userId} (${td(`side.${row.party}`)})`}
                description={duties(row.executes, row.approves)}
              />
            </List.Item>
          )}
        />
        <div>
          <Typography.Text strong>{t("review.people.signers")}</Typography.Text>
          {contract.signers.length ? (
            <ol style={{ margin: "8px 0 0", paddingInlineStart: 20 }}>
              {contract.signers.map((signer, index) => (
                <li key={index}>
                  {signer.userId} ({td(`side.${signer.party}`)})
                </li>
              ))}
            </ol>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t("review.people.noSigners")}
            />
          )}
        </div>
      </Space>
    </StepSection>
  );
}
