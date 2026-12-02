import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Flex,
  Input,
  Select,
  Space,
  Table,
  Typography,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { SignerOrderActions } from "@/shared/ui/SignerOrderActions";
import { useErrorText } from "../lib/errorText";
import {
  MAX_SIGNERS,
  isMemberSigner,
  move,
  sodClash,
  toMemberRows,
  type MemberRow,
} from "../lib/members";
import {
  EVENT_TYPES,
  type Member,
  type Milestone,
  type Party,
  type Signer,
} from "../types";
import { FieldError } from "./FieldError";
import { StepSection } from "./StepSection";
import styles from "./MembersStep.module.css";

type Problems = Record<number, Record<string, string>>;

interface Props {
  milestones: Milestone[];
  members: Member[];
  signers: Signer[];
  problems: { members: Problems; signers: Problems };
  busy: boolean;
  onSubmit: (rows: MemberRow[], signers: Signer[]) => void;
  /** More actions beside the save button (leaving the wizard). */
  footer?: ReactNode;
}

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];
const emptyMember = (): MemberRow => ({
  userId: "",
  party: "SUPPLIER",
  executes: [],
  approves: [],
  eventTypes: [],
});

/**
 * Step 3: who works on the contract and who signs it. A signer is picked from the members of their
 * party; one whose member was removed or moved is marked at once (the service checks it again on
 * SUBMIT_REVIEW). A milestone a member executes is greyed out among those they may approve, and
 * back (BR-A07). Every row is sent as shown, so the service's problems land on the right row.
 */
export function MembersStep({
  milestones,
  members,
  signers,
  problems,
  busy,
  onSubmit,
  footer,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const [rows, setRows] = useState(() => toMemberRows(members));
  const [order, setOrder] = useState<Signer[]>(signers);

  const memberProblem = (index: number, field: string) =>
    problems.members[index]?.[field];
  const signerProblem = (index: number, field: string) =>
    problems.signers[index]?.[field];
  const changeMember = (index: number, patch: Partial<MemberRow>) =>
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  const changeSigner = (index: number, patch: Partial<Signer>) =>
    setOrder((current) =>
      current.map((signer, i) =>
        i === index ? { ...signer, ...patch } : signer,
      ),
    );
  const sequenceOptions = (taken: number[]) =>
    milestones.map((m) => ({
      value: m.sequence,
      label: t("draft.members.milestoneNo", { no: m.sequence }),
      disabled: taken.includes(m.sequence),
    }));
  const partyOptions = PARTIES.map((value) => ({
    value,
    label: td(`side.${value}`),
  }));
  const eventOptions = EVENT_TYPES.map((value) => ({
    value,
    label: td(`eventType.${value}`),
  }));
  const membersOf = (party: Party) =>
    rows
      .filter((row) => row.party === party && row.userId.trim())
      .map((row) => ({ value: row.userId.trim(), label: row.userId.trim() }));
  const listAlert = (list: Problems) => {
    const text = errorText(list[-1]?.row);
    return text ? (
      <Alert type="error" showIcon title={text} style={{ marginBottom: 12 }} />
    ) : null;
  };

  return (
    <Space orientation="vertical" size={24} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("draft.members.intro")} />

      <StepSection title={t("draft.members.membersTitle")}>
        {listAlert(problems.members)}
        <Table<MemberRow>
          rowKey={(_, index) => String(index)}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 1000 }}
          columns={[
            {
              key: "userId",
              title: t("draft.members.userId"),
              width: 170,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "userId")}>
                  <Input
                    value={row.userId}
                    aria-label={t("draft.members.userId")}
                    onChange={(e) =>
                      changeMember(index, { userId: e.target.value })
                    }
                  />
                </FieldError>
              ),
            },
            {
              key: "party",
              title: t("draft.members.party"),
              width: 150,
              render: (_, row, index) => (
                <Select
                  value={row.party}
                  options={partyOptions}
                  aria-label={t("draft.members.party")}
                  style={{ width: "100%" }}
                  onChange={(party) => changeMember(index, { party })}
                />
              ),
            },
            {
              key: "executes",
              title: t("draft.members.executes"),
              width: 200,
              render: (_, row, index) => (
                <Select
                  mode="multiple"
                  value={row.executes}
                  options={sequenceOptions(row.approves)}
                  aria-label={t("draft.members.executes")}
                  style={{ width: "100%" }}
                  onChange={(executes: number[]) =>
                    changeMember(index, { executes })
                  }
                />
              ),
            },
            {
              key: "approves",
              title: t("draft.members.approves"),
              width: 200,
              render: (_, row, index) => (
                <FieldError
                  code={
                    memberProblem(index, "duties") ??
                    (sodClash(row).length ? "SOD_CONFLICT" : undefined)
                  }
                >
                  <Select
                    mode="multiple"
                    value={row.approves}
                    options={sequenceOptions(row.executes)}
                    aria-label={t("draft.members.approves")}
                    style={{ width: "100%" }}
                    onChange={(approves: number[]) =>
                      changeMember(index, { approves })
                    }
                  />
                </FieldError>
              ),
            },
            {
              key: "eventTypes",
              title: t("draft.members.eventTypes"),
              width: 240,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "eventTypes")}>
                  <Select
                    mode="multiple"
                    value={row.eventTypes}
                    aria-label={t("draft.members.eventTypes")}
                    style={{ width: "100%" }}
                    options={eventOptions}
                    onChange={(eventTypes) =>
                      changeMember(index, { eventTypes })
                    }
                  />
                </FieldError>
              ),
            },
            {
              key: "remove",
              width: 56,
              render: (_, __, index) => (
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("draft.members.remove")}
                  onClick={() =>
                    setRows((current) => current.filter((_, i) => i !== index))
                  }
                />
              ),
            },
          ]}
        />
        <Button
          icon={<PlusOutlined />}
          style={{ marginTop: 12 }}
          onClick={() => setRows((current) => [...current, emptyMember()])}
          data-testid="member-add"
        >
          {t("draft.members.add")}
        </Button>
      </StepSection>

      <StepSection title={t("draft.members.signersTitle")}>
        <Typography.Paragraph type="secondary">
          {t("draft.members.signersHint")}
        </Typography.Paragraph>
        {listAlert(problems.signers)}
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          {order.map((signer, index) => (
            <div key={index} className={styles.signer} data-testid="signer-row">
              <span
                className={`${styles.badge} ${styles[signer.party]}`}
                aria-label={t("draft.members.signerOrder", {
                  order: index + 1,
                })}
              >
                {index + 1}
              </span>
              <Select
                value={signer.party}
                options={partyOptions}
                aria-label={t("draft.members.party")}
                onChange={(party: Party) =>
                  changeSigner(index, { party, userId: "" })
                }
              />
              <FieldError
                code={
                  signerProblem(index, "userId") ??
                  (signer.userId && !isMemberSigner(signer, rows)
                    ? "INVALID_SIGNER"
                    : undefined)
                }
              >
                <Select
                  value={signer.userId || undefined}
                  options={membersOf(signer.party)}
                  style={{ width: "100%" }}
                  placeholder={t("draft.members.signerPick")}
                  aria-label={t("draft.members.userId")}
                  onChange={(userId: string) => changeSigner(index, { userId })}
                />
              </FieldError>
              <SignerOrderActions
                first={index === 0}
                last={index === order.length - 1}
                onUp={() => setOrder((current) => move(current, index, -1))}
                onDown={() => setOrder((current) => move(current, index, 1))}
                onRemove={() =>
                  setOrder((current) => current.filter((_, i) => i !== index))
                }
              />
            </div>
          ))}
          <div className={styles.footer}>
            <Button
              icon={<PlusOutlined />}
              disabled={order.length >= MAX_SIGNERS}
              onClick={() =>
                setOrder((current) => [
                  ...current,
                  { party: "BUYER", userId: "" },
                ])
              }
              data-testid="signer-add"
            >
              {t("draft.members.addSigner")}
            </Button>
            <Typography.Text type="secondary" data-testid="signer-count">
              {t("draft.members.signerCount", {
                count: order.length,
                max: MAX_SIGNERS,
              })}
            </Typography.Text>
          </div>
        </Space>
      </StepSection>

      <Flex justify="flex-end" gap={8} wrap>
        {footer}
        <Button
          type="primary"
          loading={busy}
          onClick={() => onSubmit(rows, order)}
          data-testid="members-submit"
        >
          {t("draft.members.save")}
        </Button>
      </Flex>
    </Space>
  );
}
