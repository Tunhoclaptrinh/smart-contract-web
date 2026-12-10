import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntApp } from "antd";
import { renderWithApp } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { MembersStep, matchesPerson } from "./MembersStep";

const props = {
  milestones: [],
  members: [{ userId: "u-owner", party: "BUYER" as const, duties: [] }],
  signers: [],
  problems: { members: {}, signers: {} },
  busy: false,
  onSubmit: () => undefined,
};

describe("members step: signing turns", () => {
  it("shows one turn per role of the template, in its order, with no way to add or reorder", () => {
    renderWithApp(
      <MembersStep
        {...props}
        signerRoles="SUPPLIER;FINANCE_APPROVER;CONTRACT_OWNER"
        templateName="Ba người ký"
      />,
    );
    const roles = screen
      .getAllByTestId("signer-role")
      .map((n) => n.textContent);
    expect(roles).toEqual([
      expect.stringContaining("Nhà cung cấp"),
      expect.stringContaining("Phê duyệt tài chính"),
      expect.stringContaining("Chủ hợp đồng"),
    ]);
    expect(screen.getByTestId("contract-template-picker")).toHaveTextContent(
      'Ký theo mẫu "Ba người ký": 3 lượt',
    );
    expect(screen.queryByTestId("signer-count")).toBeNull();
    expect(screen.queryByTestId("signer-up")).toBeNull();
  });

  it("an older draft without the template's order keeps free signers", () => {
    renderWithApp(<MembersStep {...props} />);
    expect(screen.queryByTestId("signer-role")).toBeNull();
    expect(screen.getByTestId("signer-add")).toBeEnabled();
  });
});

describe("members step: roles", () => {
  const team = [
    {
      userId: "u-owner",
      party: "BUYER" as const,
      role: "CONTRACT_OWNER",
      duties: [],
    },
    { userId: "u-fin", party: "BUYER" as const, duties: [] },
    {
      userId: "u-supplier",
      party: "SUPPLIER" as const,
      role: "SUPPLIER",
      duties: [],
    },
  ];

  it("offers the buyer's roles to a buyer member and only Supplier to a supplier member", async () => {
    const user = userEvent.setup();
    renderWithApp(<MembersStep {...props} members={team} />);
    const [, finRole, supplierRole] = screen.getAllByTestId("member-role");
    await user.click(within(finRole).getByRole("combobox"));
    const buyerList = await screen.findByRole("listbox");
    expect(
      within(buyerList.parentElement!).getByText("Phê duyệt tài chính"),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(within(supplierRole).getByRole("combobox"));
    const lists = await screen.findAllByRole("listbox");
    const supplierList = lists.at(-1)!.parentElement!;
    expect(within(supplierList).getByText("Nhà cung cấp")).toBeInTheDocument();
    expect(within(supplierList).queryByText("Chủ hợp đồng")).toBeNull();
  });

  it("marks a signer whose role is not the turn's", () => {
    renderWithApp(
      <MembersStep
        {...props}
        members={team}
        signerRoles="FINANCE_APPROVER;SUPPLIER"
        signers={[
          { party: "BUYER", userId: "u-owner" },
          { party: "SUPPLIER", userId: "u-supplier" },
        ]}
      />,
    );
    expect(
      screen.getByText(
        "Người ký chưa đúng thứ tự vai trò ký của mẫu hợp đồng.",
      ),
    ).toBeInTheDocument();
  });

  it("the service's ROLE_WRONG_SIDE shows on the member's role", () => {
    renderWithApp(
      <MembersStep
        {...props}
        members={team}
        problems={{ members: { 1: { role: "ROLE_WRONG_SIDE" } }, signers: {} }}
      />,
    );
    expect(screen.getByText(/Vai trò này thuộc bên kia/)).toBeInTheDocument();
  });
});

describe("members step: approval policy", () => {
  const milestones = [
    { sequence: 1, approval: "CONTRACT" },
  ] as unknown as Parameters<typeof MembersStep>[0]["milestones"];

  it("names the roles the policy still needs, and goes once a buyer member holds them", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="FINANCE_PLUS_OWNER"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [],
          },
          { userId: "u-fin", party: "BUYER", duties: [] },
        ]}
      />,
    );
    expect(screen.getByTestId("approval-role-gap")).toHaveTextContent(
      "Phê duyệt tài chính",
    );
    // The milestone says what it lacks: nobody could approve it yet.
    expect(screen.getByTestId("milestone-team-card")).toHaveTextContent(
      "Còn thiếu người làm và người duyệt",
    );
    const [, finRole] = screen.getAllByTestId("member-role");
    await user.click(within(finRole).getByRole("combobox"));
    const option = (await screen.findAllByText("Phê duyệt tài chính")).find(
      (node) => node.closest(".ant-select-item-option"),
    );
    await user.click(option!);
    expect(screen.queryByTestId("approval-role-gap")).toBeNull();
    expect(screen.getByTestId("milestone-team-card")).toHaveTextContent(
      "Thiếu người làm",
    );
  });
});

describe("members step: approving one's own milestone", () => {
  it("flags a milestone whose only approver carries it out, and clears once someone else does", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={
          [
            { sequence: 1, approval: "CONTRACT", eventTypes: [] },
          ] as unknown as Parameters<typeof MembersStep>[0]["milestones"]
        }
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [{ sequence: 1, duty: "EXECUTOR" }],
          },
          { userId: "u-fin", party: "BUYER", duties: [] },
        ]}
      />,
    );
    const card = screen.getByTestId("milestone-team-card");
    expect(card).toHaveTextContent("Người làm tự duyệt");
    expect(screen.getByTestId("self-approval")).toBeInTheDocument();
    // A buyer colleague who does not approve takes the milestone over from the owner.
    await user.click(within(card).getByLabelText("Thêm người làm mốc 1"));
    await user.click(
      screen
        .getAllByText(/u-fin/)
        .find((node) => node.closest(".ant-select-item-option"))!,
    );
    const tagOf = (name: RegExp) =>
      within(card)
        .queryAllByText(name)
        .map((node) => node.closest(".ant-tag"))
        .find(Boolean) as HTMLElement | undefined;
    await user.click(
      tagOf(/Nguyễn Văn An/)!.querySelector(".ant-tag-close-icon")!,
    );
    expect(tagOf(/Nguyễn Văn An/)).toBeUndefined();
    expect(tagOf(/u-fin/)).toBeDefined();
    expect(screen.queryByTestId("self-approval")).toBeNull();
    expect(card).toHaveTextContent("Đủ người");
    expect(card).not.toHaveTextContent("Người làm tự duyệt");
  });
});

describe("members step: who carries out a milestone", () => {
  const milestones = [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Ký",
      eventTypes: ["CONTRACT_SIGNED"],
    },
    { sequence: 2, type: "DELIVERY", name: "Giao", eventTypes: ["DELIVERY"] },
  ] as unknown as Parameters<typeof MembersStep>[0]["milestones"];

  it("greys out a delivery for a buyer member but not the signing milestone", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        members={[
          { userId: "u-owner", party: "BUYER", duties: [] },
          {
            userId: "u-x",
            party: "SUPPLIER",
            duties: [{ sequence: 2, duty: "EXECUTOR" }],
          },
        ]}
      />,
    );
    await user.click(screen.getByText("Theo người"));
    const executes = screen.getAllByLabelText("Thực hiện mốc");
    await user.click(executes[0]);
    const options = await screen.findAllByRole("option");
    const list = options[0].closest(".ant-select-dropdown")!;
    const item = (text: RegExp) =>
      within(list as HTMLElement)
        .getByText(text)
        .closest(".ant-select-item-option");
    expect(item(/^MS2/)).toHaveClass("ant-select-item-option-disabled");
    expect(item(/^MS1/)).not.toHaveClass("ant-select-item-option-disabled");
  });
});

describe("members step: duties from the role", () => {
  const milestones = [
    { sequence: 1, type: "SIGNING", name: "Ký", eventTypes: [] },
    { sequence: 2, type: "DELIVERY", name: "Giao", eventTypes: ["DELIVERY"] },
  ] as unknown as Parameters<typeof MembersStep>[0]["milestones"];

  it("picking a role ticks the milestones that role carries out and approves", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="FINANCE_PLUS_OWNER"
        members={[
          { userId: "u-owner", party: "BUYER", duties: [] },
          { userId: "u-fin", party: "BUYER", duties: [] },
        ]}
      />,
    );
    const pick = async (index: number, name: string) => {
      const box = screen.getAllByTestId("member-role")[index];
      await user.click(within(box).getByRole("combobox"));
      // The open list only: an earlier one stays in the page, hidden.
      const option = (await screen.findAllByText(name))
        .map((node) => node.closest(".ant-select-item-option"))
        .filter((node) => node && !node.closest(".ant-select-dropdown-hidden"))
        .at(-1);
      await user.click(option as HTMLElement);
    };
    await pick(0, "Chủ hợp đồng");
    await pick(1, "Phê duyệt tài chính");
    await user.click(screen.getByText("Theo người"));
    const [ownerExecutes, finExecutes] =
      screen.getAllByLabelText("Thực hiện mốc");
    const [ownerApproves, finApproves] = screen.getAllByLabelText("Duyệt mốc");
    const tags = (input: HTMLElement) =>
      within(input.closest(".ant-select") as HTMLElement)
        .queryAllByText(/^MS\d/)
        .map((node) => node.textContent?.slice(0, 3));
    // The owner only approves (execution lets no owner submit evidence): both milestones.
    expect(tags(ownerExecutes)).toEqual([]);
    expect(tags(ownerApproves)).toEqual(["MS1", "MS2"]);
    // Finance approves both and carries out neither.
    expect(tags(finExecutes)).toEqual([]);
    expect(tags(finApproves)).toEqual(["MS1", "MS2"]);
  });
});

describe("members step: duties of the roles already given", () => {
  const milestones = [
    { sequence: 1, type: "SIGNING", name: "Ký", eventTypes: [] },
    { sequence: 2, type: "DELIVERY", name: "Giao", eventTypes: ["DELIVERY"] },
  ] as unknown as Parameters<typeof MembersStep>[0]["milestones"];

  it("ticks again by role on demand, and says when the policy needs no approval from a role", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [],
          },
          {
            userId: "u-fin",
            party: "BUYER",
            role: "FINANCE_APPROVER",
            duties: [],
          },
        ]}
      />,
    );
    // One approver is enough under this policy: finance has nothing to approve.
    expect(screen.getByTestId("member-role-idle")).toHaveTextContent(
      "không cần vai trò này duyệt mốc",
    );
    await user.click(screen.getByTestId("member-fill-duties"));
    await user.click(screen.getByText("Theo người"));
    const [ownerApproves, finApproves] = screen.getAllByLabelText("Duyệt mốc");
    const tags = (input: HTMLElement) =>
      within(input.closest(".ant-select") as HTMLElement)
        .queryAllByText(/^MS\d/)
        .map((node) => node.textContent?.slice(0, 3));
    expect(tags(ownerApproves)).toEqual(["MS1", "MS2"]);
    expect(tags(finApproves)).toEqual([]);
  });
});

describe("members step: a contract that would get stuck", () => {
  it("warns while no finance approver or contract officer can carry it on", () => {
    renderWithApp(
      <MembersStep
        {...props}
        milestones={
          [
            {
              sequence: 1,
              type: "ACCEPTANCE",
              name: "Nghiệm thu",
              eventTypes: ["ACCEPTANCE"],
            },
          ] as unknown as Parameters<typeof MembersStep>[0]["milestones"]
        }
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [{ sequence: 1, duty: "EXECUTOR" }],
          },
        ]}
      />,
    );
    const gap = screen.getByTestId("run-gap");
    expect(gap).toHaveTextContent("Phê duyệt tài chính");
    expect(gap).toHaveTextContent("Cán bộ hợp đồng");
  });
});

describe("members step: by milestone", () => {
  const milestones = [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Ký",
      eventTypes: [],
      approval: "NONE",
    },
    {
      sequence: 2,
      type: "DELIVERY",
      name: "Giao",
      eventTypes: ["DELIVERY"],
      approval: "CONTRACT",
    },
  ] as unknown as Parameters<typeof MembersStep>[0]["milestones"];

  it("opens by milestone, says what each lacks, and adds who carries one out", async () => {
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [
              { sequence: 1, duty: "EXECUTOR" },
              { sequence: 2, duty: "APPROVER" },
            ],
          },
          { userId: "u-x", party: "SUPPLIER", role: "SUPPLIER", duties: [] },
        ]}
      />,
    );
    const [signing, delivery] = screen.getAllByTestId("milestone-team-card");
    expect(signing).toHaveTextContent("Đủ người");
    expect(signing).toHaveTextContent("Mốc này không cần duyệt");
    // The delivery has its approver but no one to carry it out.
    expect(delivery).toHaveTextContent("Chưa có người làm");
    expect(screen.getByTestId("milestone-team")).toHaveTextContent(
      "1/2 mốc đủ người",
    );
    await user.click(within(delivery).getByLabelText("Thêm người làm mốc 2"));
    // Only the supplier may carry out a delivery (BR-A06); the owner approves it (BR-A07).
    const options = (await screen.findAllByRole("option")).filter(
      (node) => !node.closest(".ant-select-dropdown-hidden"),
    );
    expect(options).toHaveLength(1);
    await user.click(
      screen
        .getAllByText(/u-x/)
        .find((node) => node.closest(".ant-select-item-option"))!,
    );
    expect(screen.getByTestId("milestone-team")).toHaveTextContent(
      "2/2 mốc đủ người",
    );
    // The same member in the table: the delivery and its document ticked.
    await user.click(screen.getByText("Theo người"));
    const [, supplierExecutes] = screen.getAllByLabelText("Thực hiện mốc");
    expect(
      within(supplierExecutes.closest(".ant-select") as HTMLElement).getByText(
        /^MS2/,
      ),
    ).toBeInTheDocument();
  });
  it("with nobody picked, names who approves by role, and warns when nobody holds it", () => {
    const { unmount } = renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [{ sequence: 1, duty: "EXECUTOR" }],
          },
        ]}
      />,
    );
    const byRole = screen.getByTestId("approve-by-role");
    expect(byRole).toHaveTextContent(
      "Duyệt theo vai trò: Chủ hợp đồng (Bạn · Nguyễn Văn An)",
    );
    unmount();
    renderWithApp(
      <MembersStep
        {...props}
        milestones={milestones}
        approvalPolicy="SINGLE_BUYER_APPROVAL"
        members={[
          { userId: "u-x", party: "SUPPLIER", role: "SUPPLIER", duties: [] },
        ]}
      />,
    );
    expect(screen.getByTestId("approve-by-role")).toHaveTextContent(
      "Chủ hợp đồng (chưa ai giữ vai trò này)",
    );
  });
});

describe("members step: the signing setup", () => {
  it("an older draft orders its signers freely: counts them and moves one down", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        onSubmit={onSubmit}
        templateId="SINGLE_SIGNER"
        templateName="Một người ký"
        members={[
          { userId: "u-owner", party: "BUYER", duties: [] },
          { userId: "u-supplier", party: "SUPPLIER", duties: [] },
        ]}
        signers={[
          { party: "BUYER", userId: "u-owner" },
          { party: "SUPPLIER", userId: "u-supplier" },
        ]}
      />,
    );
    expect(screen.getByTestId("contract-template-picker")).toHaveTextContent(
      "Một người ký",
    );
    expect(screen.getByTestId("signer-count")).toHaveTextContent(
      "2/4 người ký",
    );
    const [first] = screen.getAllByTestId("signer-row");
    await user.click(within(first).getByTestId("signer-down"));
    await user.click(screen.getByTestId("members-submit"));
    expect(onSubmit.mock.calls[0][1]).toEqual([
      { party: "SUPPLIER", userId: "u-supplier" },
      { party: "BUYER", userId: "u-owner" },
    ]);
  });
});

describe("members step: people from the directory", () => {
  const nova = [
    {
      userId: "u-owner",
      name: "Nguyễn Văn An",
      email: "owner@novaan.vn",
      role: "CONTRACT_OWNER",
      title: "",
    },
    {
      userId: "u-novaan-finance",
      name: "Lê Thu Trang",
      email: "finance@novaan.vn",
      role: "FINANCE_APPROVER",
      title: "Kế toán trưởng",
    },
  ];
  const phuMinh = [
    {
      userId: "u-supplier",
      name: "Vũ Thanh Hà",
      email: "supplier@phuminh.vn",
      role: "SUPPLIER",
      title: "",
    },
  ];
  const serveDirectory = () =>
    server.use(
      http.get("*/api/v1/directory/people", ({ request }) => {
        const org = new URL(request.url).searchParams.get("organizationId");
        return org === "S015"
          ? ok({
              organization: { id: "S015", name: "Phú Minh", kind: "SUPPLIER" },
              items: phuMinh,
              total: 1,
            })
          : ok({
              organization: { id: "B010", name: "Nova An", kind: "BUYER" },
              items: nova,
              total: 2,
            });
      }),
    );

  it("opens a draft that has only its creator with the sample team", async () => {
    serveDirectory();
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithApp(
      <MembersStep {...props} supplierId="S015" onSubmit={onSubmit} />,
    );
    await waitFor(() =>
      expect(screen.getAllByTestId("member-person")).toHaveLength(2),
    );
    await user.click(screen.getByTestId("members-submit"));
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.map((row: { userId: string }) => row.userId)).toEqual(
      expect.arrayContaining(["u-owner", "u-supplier"]),
    );
  });

  it("lets a milestone take the supplier's person straight from the directory, without the sample", async () => {
    serveDirectory();
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithApp(
      <MembersStep
        {...props}
        supplierId="S015"
        milestones={
          [
            {
              sequence: 2,
              type: "DELIVERY",
              name: "Giao",
              eventTypes: ["DELIVERY"],
            },
          ] as unknown as Parameters<typeof MembersStep>[0]["milestones"]
        }
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [{ sequence: 9, duty: "APPROVER" }],
          },
        ]}
        onSubmit={onSubmit}
      />,
    );
    const pick = await screen.findByLabelText("Thêm người làm mốc 2");
    await waitFor(() => expect(pick).toBeEnabled());
    await user.click(pick);
    await user.click(await screen.findByText(/Vũ Thanh Hà/));
    await user.click(screen.getByTestId("members-submit"));
    expect(onSubmit.mock.calls[0][0]).toContainEqual(
      expect.objectContaining({
        userId: "u-supplier",
        party: "SUPPLIER",
        role: "SUPPLIER",
        executes: [2],
      }),
    );
  });

  it("picks a buyer member by email and fills their role", async () => {
    serveDirectory();
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithApp(
      <MembersStep
        {...props}
        members={[]}
        supplierId="S015"
        onSubmit={onSubmit}
      />,
    );
    await user.click(screen.getByTestId("member-add"));
    const [party] = screen.getAllByLabelText("Bên");
    await user.click(party);
    await user.click(await screen.findByTitle("Bên mua"));
    const person = await screen.findByTestId("member-person");
    await user.click(within(person).getByRole("combobox"));
    await user.keyboard("finance");
    const option = await screen.findByText(
      "finance@novaan.vn · Kế toán trưởng",
    );
    await user.click(option);
    // The box keeps the name only; the email shows on hover.
    expect(person).toHaveTextContent("Lê Thu Trang");
    expect(person).not.toHaveTextContent("finance@novaan.vn");
    await user.click(screen.getByTestId("members-submit"));
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({
      userId: "u-novaan-finance",
      party: "BUYER",
      role: "FINANCE_APPROVER",
    });
  });

  it("offers the supplier's people to a supplier row and names the signers", async () => {
    serveDirectory();
    const user = userEvent.setup();
    renderWithApp(
      <MembersStep
        {...props}
        supplierId="S015"
        members={[
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [],
          },
          {
            userId: "u-supplier",
            party: "SUPPLIER",
            role: "SUPPLIER",
            duties: [],
          },
        ]}
        signers={[
          { party: "SUPPLIER", userId: "u-supplier" },
          { party: "BUYER", userId: "u-owner" },
        ]}
      />,
    );
    const [, supplierRow] = await screen.findAllByTestId("member-person");
    expect(supplierRow).toHaveTextContent("Vũ Thanh Hà");
    expect(supplierRow).not.toHaveTextContent("supplier@phuminh.vn");
    await user.click(within(supplierRow).getByRole("combobox"));
    const list = (await screen.findAllByRole("listbox")).at(-1)!.parentElement!;
    expect(within(list).queryByText(/finance@novaan.vn/)).toBeNull();
    await user.keyboard("{Escape}");
    // Vũ Thanh Hà is already a member: a new supplier row cannot name her again.
    await user.click(screen.getByTestId("member-add"));
    const added = screen.getAllByTestId("member-person").at(-1)!;
    await user.click(within(added).getByRole("combobox"));
    const options = (await screen.findAllByRole("listbox")).at(
      -1,
    )!.parentElement!;
    expect(
      within(options).getByText("Vũ Thanh Hà").closest(".ant-select-item"),
    ).toHaveClass("ant-select-item-option-disabled");
    expect(screen.getByTestId("signer-list")).toHaveTextContent("Vũ Thanh Hà");
  });

  it("falls back to typing the id when the directory cannot be read", async () => {
    server.use(
      http.get("*/api/v1/directory/people", () =>
        fail(403, "PERMISSION_DENIED"),
      ),
    );
    renderWithApp(<MembersStep {...props} supplierId="S015" />);
    expect(
      await screen.findByPlaceholderText("Mã người dùng, vd u-supplier"),
    ).toHaveValue("u-owner");
    expect(screen.queryByTestId("member-person")).toBeNull();
  });
});

describe("matchesPerson", () => {
  it("finds a person by any words of the name or email, without accents or case", () => {
    const text = "Vũ Thanh Hà supplier@phuminh.vn";
    expect(matchesPerson(text, "vu ha")).toBe(true);
    expect(matchesPerson(text, "VŨ")).toBe(true);
    expect(matchesPerson(text, "phuminh")).toBe(true);
    expect(matchesPerson("Đỗ Minh Khoa", "do khoa")).toBe(true);
    expect(matchesPerson(text, "trang")).toBe(false);
  });
});

describe("members step: deviation reviewer", () => {
  it("asks for a legal reviewer or the controller when some term is beyond the playbook", () => {
    const { unmount } = renderWithApp(
      <MembersStep {...props} deviationRequired />,
    );
    expect(screen.getByTestId("deviation-reviewer-gap")).toHaveTextContent(
      "cần Cán bộ hợp đồng bên mua hoặc",
    );
    unmount();
    renderWithApp(
      <MembersStep
        {...props}
        deviationRequired
        members={[
          ...props.members,
          {
            userId: "u-ctrl",
            party: "BUYER",
            role: "ADMIN_AUDITOR",
            duties: [],
          },
        ]}
      />,
    );
    expect(screen.queryByTestId("deviation-reviewer-gap")).toBeNull();
  });

  it("says nothing when every term is within the playbook", () => {
    renderWithApp(<MembersStep {...props} />);
    expect(screen.queryByTestId("deviation-reviewer-gap")).toBeNull();
  });
});

describe("members step: the sample fill", () => {
  const supplierDirectory = (items: unknown[]) =>
    server.use(
      http.get("*/api/v1/directory/people", ({ request }) => {
        const org = new URL(request.url).searchParams.get("organizationId");
        return org
          ? ok({
              organization: { id: org, name: "Minh Thư", kind: "SUPPLIER" },
              items,
              total: items.length,
            })
          : ok({
              organization: { id: "B010", name: "Nova An", kind: "BUYER" },
              items: [
                {
                  userId: "u-owner",
                  name: "Nguyễn Văn An",
                  email: "owner@novaan.vn",
                  role: "CONTRACT_OWNER",
                  title: "",
                },
              ],
              total: 1,
            });
      }),
    );
  const milestones = [
    {
      sequence: 1,
      type: "DELIVERY",
      name: "Giao hàng",
      paymentPercent: "100.00",
      dueDate: "2027-03-01",
      plannedVnd: "100000000",
      eventTypes: ["DELIVERY"],
      approval: "CONTRACT",
    },
  ] as never;

  it("proposes this supplier's own representative, not the demo account", async () => {
    supplierDirectory([
      {
        userId: "u-admin",
        name: "Quản trị Minh Thư",
        email: "admin@minhthu.vn",
        role: "ORG_ADMIN",
        title: "",
      },
      {
        userId: "u-minhthu-rep",
        name: "Trần Minh Thư",
        email: "kyhd@minhthu.vn",
        role: "SUPPLIER",
        title: "",
      },
    ]);
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithApp(
      <AntApp>
        <MembersStep
          {...props}
          milestones={milestones}
          supplierId="ORG-MINHTHU"
          onSubmit={onSubmit}
        />
      </AntApp>,
    );
    await screen.findAllByTestId("member-card");
    await waitFor(() =>
      expect(screen.getByTestId("members-demo-fill")).toBeEnabled(),
    );
    await user.click(screen.getByTestId("members-demo-fill"));
    await user.click(screen.getByTestId("members-submit"));
    const [rows, signers] = onSubmit.mock.calls[0];
    expect(rows.map((row: { userId: string }) => row.userId)).toContain(
      "u-minhthu-rep",
    );
    expect(rows.map((row: { userId: string }) => row.userId)).not.toContain(
      "u-supplier",
    );
    expect(signers.map((s: { userId: string }) => s.userId)).toContain(
      "u-minhthu-rep",
    );
  });

  it("says how to get a representative when the supplier has only its administrator", async () => {
    supplierDirectory([
      {
        userId: "u-admin",
        name: "Quản trị Minh Thư",
        email: "admin@minhthu.vn",
        role: "ORG_ADMIN",
        title: "",
      },
    ]);
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MembersStep
          {...props}
          milestones={milestones}
          supplierId="ORG-MINHTHU"
        />
      </AntApp>,
    );
    await screen.findAllByTestId("member-card");
    await waitFor(() =>
      expect(screen.getByTestId("members-demo-fill")).toBeEnabled(),
    );
    await user.click(screen.getByTestId("members-demo-fill"));
    expect(
      await screen.findByText(/chưa có người đại diện để ký/),
    ).toBeInTheDocument();
  });

  it("hands a buyer milestone the owner alone would approve to a finance colleague", async () => {
    server.use(
      http.get("*/api/v1/directory/people", ({ request }) => {
        const org = new URL(request.url).searchParams.get("organizationId");
        return org
          ? ok({
              organization: { id: org, name: "Minh Thư", kind: "SUPPLIER" },
              items: [
                {
                  userId: "u-minhthu-rep",
                  name: "Trần Minh Thư",
                  email: "kyhd@minhthu.vn",
                  role: "SUPPLIER",
                  title: "",
                },
              ],
              total: 1,
            })
          : ok({
              organization: { id: "B010", name: "Nova An", kind: "BUYER" },
              items: [
                {
                  userId: "u-owner",
                  name: "Nguyễn Văn An",
                  email: "owner@novaan.vn",
                  role: "CONTRACT_OWNER",
                  title: "",
                },
                {
                  userId: "u-novaan-finance",
                  name: "Lê Thu Trang",
                  email: "finance@novaan.vn",
                  role: "FINANCE_APPROVER",
                  title: "Kế toán trưởng",
                },
              ],
              total: 2,
            });
      }),
    );
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithApp(
      <AntApp>
        <MembersStep
          {...props}
          milestones={
            [
              {
                sequence: 1,
                type: "SIGNING",
                name: "Ký",
                eventTypes: ["CONTRACT_SIGNED"],
                approval: "CONTRACT",
              },
            ] as never
          }
          approvalPolicy="SINGLE_BUYER_APPROVAL"
          supplierId="ORG-MINHTHU"
          onSubmit={onSubmit}
        />
      </AntApp>,
    );
    await screen.findAllByTestId("member-card");
    await waitFor(() =>
      expect(screen.getByTestId("members-demo-fill")).toBeEnabled(),
    );
    await user.click(screen.getByTestId("members-demo-fill"));
    await user.click(screen.getByTestId("members-submit"));
    const [rows] = onSubmit.mock.calls[0];
    const executes = (userId: string) =>
      rows.find((row: { userId: string }) => row.userId === userId)?.executes;
    expect(executes("u-novaan-finance")).toEqual([1]);
    expect(executes("u-owner")).toEqual([]);
  });
});
