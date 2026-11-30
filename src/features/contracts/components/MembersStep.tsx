import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Form,
  Input,
  Select,
  Space,
  Table,
  Typography,
} from "antd";
import {
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { StepSection } from "./StepSection";
import { moveUp, sodClash, toMemberRows, type MemberRow } from "../lib/members";
import {
  EVENT_TYPES,
  type Member,
  type Milestone,
  type Party,
  type Signer,
} from "../types";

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
const MAX_SIGNERS = 4;
const emptyMember = (): MemberRow => ({
  userId: "",
  party: "SUPPLIER",
  executes: [],
  approves: [],
  eventTypes: [],
});

/**
 * Step 3: who works on the contract and who signs it. A signer is picked from the members of their
 * party, so a signer is always a member (the service checks it again on SUBMIT_REVIEW). A milestone
 * a member executes is greyed out among those they may approve, and back (BR-A07).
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
  const [rows, setRows] = useState(() => toMemberRows(members));
  const [order, setOrder] = useState<Signer[]>(signers);

  const error = (list: Problems, index: number, field: string) => {
    const code = list[index]?.[field];
    return code
      ? t(`errors.${code}`, { defaultValue: t("errors.INVALID") })
      : null;
  };
  const listError = (list: Problems) => error(list, -1, "row");
  const change = (index: number, patch: Partial<MemberRow>) =>
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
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
  const membersOf = (party: Party) =>
    rows
      .filter((row) => row.party === party && row.userId.trim())
      .map((row) => ({ value: row.userId.trim(), label: row.userId.trim() }));

  return (
    <Space orientation="vertical" size={24} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("draft.members.intro")} />

      <StepSection title={t("draft.members.membersTitle")}>
        {listError(problems.members) ? (
          <Alert
            type="error"
            showIcon
            title={listError(problems.members)}
            style={{ marginBottom: 12 }}
          />
        ) : null}
        <Table<MemberRow>
          rowKey={(_, index) => String(index)}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 1000 }}
          data-testid="member-table"
          columns={[
            {
              key: "userId",
              title: t("draft.members.userId"),
              width: 170,
              render: (_, row, index) => (
                <Form.Item
                  style={{ margin: 0 }}
                  validateStatus={
                    error(problems.members, index, "userId")
                      ? "error"
                      : undefined
                  }
                  help={error(problems.members, index, "userId")}
                >
                  <Input
                    value={row.userId}
                    aria-label={t("draft.members.userId")}
                    onChange={(e) => change(index, { userId: e.target.value })}
                  />
                </Form.Item>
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
                  onChange={(party) => change(index, { party })}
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
                  onChange={(executes: number[]) => change(index, { executes })}
                />
              ),
            },
            {
              key: "approves",
              title: t("draft.members.approves"),
              width: 200,
              render: (_, row, index) => (
                <Form.Item
                  style={{ margin: 0 }}
                  validateStatus={
                    error(problems.members, index, "duties") ||
                    sodClash(row).length
                      ? "error"
                      : undefined
                  }
                  help={error(problems.members, index, "duties")}
                >
                  <Select
                    mode="multiple"
                    value={row.approves}
                    options={sequenceOptions(row.executes)}
                    aria-label={t("draft.members.approves")}
                    style={{ width: "100%" }}
                    onChange={(approves: number[]) =>
                      change(index, { approves })
                    }
                  />
                </Form.Item>
              ),
            },
            {
              key: "eventTypes",
              title: t("draft.members.eventTypes"),
              width: 240,
              render: (_, row, index) => (
                <Form.Item
                  style={{ margin: 0 }}
                  validateStatus={
                    error(problems.members, index, "eventTypes")
                      ? "error"
                      : undefined
                  }
                  help={error(problems.members, index, "eventTypes")}
                >
                  <Select
                    mode="multiple"
                    value={row.eventTypes}
                    aria-label={t("draft.members.eventTypes")}
                    style={{ width: "100%" }}
                    options={EVENT_TYPES.map((value) => ({
                      value,
                      label: td(`eventType.${value}`),
                    }))}
                    onChange={(eventTypes) => change(index, { eventTypes })}
                  />
                </Form.Item>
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
        {listError(problems.signers) ? (
          <Alert
            type="error"
            showIcon
            title={listError(problems.signers)}
            style={{ marginBottom: 12 }}
          />
        ) : null}
        <Space orientation="vertical" style={{ width: "100%" }}>
          {order.map((signer, index) => (
            <Space key={index} wrap data-testid="signer-row">
              <Typography.Text strong>{index + 1}.</Typography.Text>
              <Select
                value={signer.party}
                options={partyOptions}
                style={{ width: 160 }}
                aria-label={t("draft.members.party")}
                onChange={(party: Party) =>
                  setOrder((current) =>
                    current.map((s, i) =>
                      i === index ? { party, userId: "" } : s,
                    ),
                  )
                }
              />
              <Form.Item
                style={{ margin: 0 }}
                validateStatus={
                  error(problems.signers, index, "userId") ? "error" : undefined
                }
                help={error(problems.signers, index, "userId")}
              >
                <Select
                  value={signer.userId || undefined}
                  options={membersOf(signer.party)}
                  style={{ width: 220 }}
                  aria-label={t("draft.members.userId")}
                  onChange={(userId: string) =>
                    setOrder((current) =>
                      current.map((s, i) =>
                        i === index ? { ...s, userId } : s,
                      ),
                    )
                  }
                />
              </Form.Item>
              <Button
                type="text"
                icon={<ArrowUpOutlined />}
                disabled={index === 0}
                aria-label={t("draft.members.moveUp")}
                onClick={() => setOrder((current) => moveUp(current, index))}
              />
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={t("draft.members.remove")}
                onClick={() =>
                  setOrder((current) => current.filter((_, i) => i !== index))
                }
              />
            </Space>
          ))}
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
        </Space>
      </StepSection>

      <Space wrap>
        <Button
          type="primary"
          loading={busy}
          onClick={() => onSubmit(rows, order)}
          data-testid="members-submit"
        >
          {t("draft.members.save")}
        </Button>
        {footer}
      </Space>
    </Space>
  );
}
