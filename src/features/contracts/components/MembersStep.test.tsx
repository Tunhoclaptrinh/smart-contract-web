import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    expect(screen.getByTestId("signer-count")).toHaveTextContent(
      '3 lượt ký theo mẫu "Ba người ký"',
    );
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
    const [, finRole] = screen.getAllByTestId("member-role");
    await user.click(within(finRole).getByRole("combobox"));
    const option = (await screen.findAllByText("Phê duyệt tài chính")).find(
      (node) => node.closest(".ant-select-item-option"),
    );
    await user.click(option!);
    expect(screen.queryByTestId("approval-role-gap")).toBeNull();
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

describe("members step: CodeCash's signing setup", () => {
  it("an older draft orders its signers as CodeCash did: side, person, up and down, count", async () => {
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
