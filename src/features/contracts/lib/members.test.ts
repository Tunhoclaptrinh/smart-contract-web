import { describe, expect, it } from "vitest";
import { listProblems } from "./draftForm";
import {
  coverageOf,
  isEvaluated,
  dutiesFor,
  setApprover,
  setExecutor,
  isMemberSigner,
  move,
  sodClash,
  toMemberRows,
  toMembers,
  toSigners,
  runGaps,
  suggestTeam,
  fitsTurn,
  canExecute,
  isOtherSideRole,
  missingApprovalRoles,
  signersForRoles,
} from "./members";

describe("members", () => {
  it("splits duties into executed and approved milestones, and back", () => {
    const members = [
      {
        userId: "u-owner",
        party: "BUYER" as const,
        role: "CONTRACT_OWNER",
        duties: [
          { sequence: 3, duty: "APPROVER" as const },
          { sequence: 2, duty: "EXECUTOR" as const },
          { sequence: 1, duty: "APPROVER" as const },
        ],
      },
    ];
    const [row] = toMemberRows(members);
    expect(row).toMatchObject({
      executes: [2],
      approves: [1, 3],
      eventTypes: [],
    });
    expect(toMembers([row])[0].duties).toEqual([
      { sequence: 2, duty: "EXECUTOR" },
      { sequence: 1, duty: "APPROVER" },
      { sequence: 3, duty: "APPROVER" },
    ]);
  });

  it("sends every row in screen order, trimmed, so problems match the rows", () => {
    const rows = [
      {
        userId: " u-sup ",
        party: "SUPPLIER" as const,
        executes: [1],
        approves: [],
        eventTypes: [],
      },
      {
        userId: "  ",
        party: "BUYER" as const,
        executes: [],
        approves: [],
        eventTypes: [],
      },
    ];
    expect(toMembers(rows).map((m) => m.userId)).toEqual(["u-sup", ""]);
  });

  it("finds a milestone a member would both execute and approve (BR-A07)", () => {
    expect(sodClash({ executes: [1, 2], approves: [2, 3] })).toEqual([2]);
    expect(sodClash({ executes: [1], approves: [2] })).toEqual([]);
  });
});

describe("signers", () => {
  it("keeps the order and every row", () => {
    expect(
      toSigners([
        { party: "BUYER", userId: "u-owner" },
        { party: "SUPPLIER", userId: "" },
        { party: "SUPPLIER", userId: " u-sup" },
      ]),
    ).toEqual([
      { party: "BUYER", userId: "u-owner" },
      { party: "SUPPLIER", userId: "" },
      { party: "SUPPLIER", userId: "u-sup" },
    ]);
  });

  it("moves a signer up or down, never past the ends", () => {
    expect(move(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(move(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("a signer must still be a member of their party", () => {
    const rows = [
      {
        userId: "u-owner",
        party: "BUYER" as const,
        executes: [],
        approves: [],
        eventTypes: [],
      },
    ];
    expect(isMemberSigner({ party: "BUYER", userId: "u-owner" }, rows)).toBe(
      true,
    );
    expect(isMemberSigner({ party: "SUPPLIER", userId: "u-owner" }, rows)).toBe(
      false,
    );
    expect(isMemberSigner({ party: "BUYER", userId: "u-gone" }, rows)).toBe(
      false,
    );
  });

  it("reads the service's signer problems by row", () => {
    expect(
      listProblems(
        [
          { field: "signers", code: "SIGNER_COUNT" },
          { field: "signers.1.userId", code: "INVALID_SIGNER" },
        ],
        "signers",
      ),
    ).toEqual({
      [-1]: { row: "SIGNER_COUNT" },
      1: { userId: "INVALID_SIGNER" },
    });
  });
});

describe("suggestTeam", () => {
  const goods = [
    {
      sequence: 1,
      eventTypes: ["CONTRACT_SIGNED" as const],
      approval: "CONTRACT",
    },
    {
      sequence: 2,
      eventTypes: ["DELIVERY" as const, "INVOICE" as const],
      approval: "CONTRACT",
    },
    { sequence: 3, eventTypes: ["ACCEPTANCE" as const], approval: "CONTRACT" },
    {
      sequence: 4,
      eventTypes: ["WARRANTY_COMPLETED" as const],
      approval: "NONE",
    },
  ];

  it("gives each milestone to the party whose documents complete it (BR-A06)", () => {
    const { rows } = suggestTeam(goods, "u-owner", "u-supplier");
    expect(rows[0]).toMatchObject({
      userId: "u-owner",
      party: "BUYER",
      executes: [1, 3],
    });
    expect(rows[1]).toMatchObject({
      userId: "u-supplier",
      party: "SUPPLIER",
      executes: [2, 4],
    });
    expect(rows[0].eventTypes).toEqual(["CONTRACT_SIGNED", "ACCEPTANCE"]);
    expect(rows[1].eventTypes).toEqual([
      "DELIVERY",
      "INVOICE",
      "WARRANTY_COMPLETED",
    ]);
  });

  it("hands the buyer's work to a colleague when the owner alone would approve it (BR-A07 by role)", () => {
    const { rows } = suggestTeam(
      goods,
      "u-owner",
      "u-supplier",
      undefined,
      undefined,
      {
        policy: "SINGLE_BUYER_APPROVAL",
        colleague: { userId: "u-fin", role: "FINANCE_APPROVER" },
      },
    );
    expect(rows.map((r) => [r.userId, r.role, r.executes])).toEqual([
      ["u-owner", "CONTRACT_OWNER", []],
      ["u-fin", "FINANCE_APPROVER", [1, 3]],
      ["u-supplier", "SUPPLIER", [2, 4]],
    ]);
    expect(rows[1].eventTypes).toEqual(["CONTRACT_SIGNED", "ACCEPTANCE"]);
    // Every milestone staffed, none approved only by the person doing it.
    for (const m of goods)
      expect(coverageOf(m, rows, "SINGLE_BUYER_APPROVAL").selfApproved).toBe(
        false,
      );
    // With a second approving role the owner keeps their work: someone else approves it too.
    const dual = suggestTeam(
      goods,
      "u-owner",
      "u-supplier",
      undefined,
      undefined,
      {
        policy: "DUAL_APPROVAL",
        colleague: { userId: "u-legal", role: "LEGAL_REVIEWER" },
      },
    );
    expect(dual.rows.map((r) => r.userId)).toEqual(["u-owner", "u-supplier"]);
  });

  it("keeps the owner approving the supplier's work when a colleague takes the buyer's", () => {
    const { rows } = suggestTeam(
      goods,
      "u-owner",
      "u-supplier",
      undefined,
      undefined,
      {
        policy: "SINGLE_BUYER_APPROVAL",
        colleague: { userId: "u-fin", role: "FINANCE_APPROVER" },
      },
    );
    expect(rows[0].approves).toEqual([2]);
    expect(rows[1].approves).toEqual([]);
  });

  it("hands a custom milestone to the colleague even under AUTO: the owner approves it", () => {
    const { rows } = suggestTeam(
      [{ sequence: 1, type: "OTHER", eventTypes: [], approval: "CONTRACT" }],
      "u-owner",
      "u-supplier",
      undefined,
      undefined,
      {
        policy: "AUTO_IF_ALL_CONDITIONS",
        colleague: { userId: "u-fin", role: "FINANCE_APPROVER" },
      },
    );
    expect(rows.map((r) => [r.userId, r.executes])).toEqual([
      ["u-owner", []],
      ["u-fin", [1]],
      ["u-supplier", []],
    ]);
  });

  it("gives the colleague nothing when no policy is set", () => {
    const { rows } = suggestTeam(
      goods,
      "u-owner",
      "u-supplier",
      undefined,
      undefined,
      { colleague: { userId: "u-fin", role: "FINANCE_APPROVER" } },
    );
    expect(rows.map((r) => r.userId)).toEqual(["u-owner", "u-supplier"]);
    expect(rows[0].executes).toEqual([1, 3]);
  });

  it("the buyer approves only what the supplier does, never their own work (BR-A07)", () => {
    const { rows } = suggestTeam(goods, "u-owner", "u-supplier");
    expect(rows[0].approves).toEqual([2]);
    expect(rows.flatMap(sodClash)).toEqual([]);
  });

  it("a milestone with both parties' documents goes to both; the buyer does not approve it", () => {
    const { rows } = suggestTeam(
      [
        {
          sequence: 1,
          eventTypes: ["UAT_PASSED", "INVOICE"],
          approval: "CONTRACT",
        },
      ],
      "u-owner",
      "u-supplier",
    );
    expect(rows.map((row) => row.executes)).toEqual([[1], [1]]);
    expect(rows[0].approves).toEqual([]);
    expect(rows.map((row) => row.eventTypes)).toEqual([
      ["UAT_PASSED"],
      ["INVOICE"],
    ]);
  });

  it("with a contract officer the owner only approves and finance pays (no stuck milestone)", () => {
    const { rows, signers } = suggestTeam(
      goods,
      "u-owner",
      "u-supplier",
      ["CONTRACT_OWNER", "FINANCE_APPROVER", "SUPPLIER"],
      undefined,
      { policy: "FINANCE_PLUS_OWNER", officer: "u-legal", finance: "u-fin" },
    );
    expect(rows.map((r) => [r.userId, r.role, r.executes, r.approves])).toEqual(
      [
        ["u-owner", "CONTRACT_OWNER", [], [1, 2, 3]],
        ["u-legal", "LEGAL_REVIEWER", [1, 3], []],
        ["u-fin", "FINANCE_APPROVER", [], [1, 2, 3]],
        ["u-supplier", "SUPPLIER", [2, 4], []],
      ],
    );
    expect(signers.map((s) => s.userId)).toEqual([
      "u-owner",
      "u-fin",
      "u-supplier",
    ]);
    expect(runGaps(rows, goods)).toEqual({ payer: false, submitters: [] });
    expect(rows.flatMap(sodClash)).toEqual([]);
  });

  it("both parties sign, buyer first", () => {
    expect(suggestTeam(goods, "u-owner", "u-supplier").signers).toEqual([
      { party: "BUYER", userId: "u-owner" },
      { party: "SUPPLIER", userId: "u-supplier" },
    ]);
  });
});

describe("signing turns of the template", () => {
  it("one turn per role, of its party, keeping a signer already in the right turn", () => {
    expect(
      signersForRoles(
        ["SUPPLIER", "FINANCE_APPROVER", "CONTRACT_OWNER"],
        [
          { party: "SUPPLIER", userId: "u-supplier" },
          { party: "SUPPLIER", userId: "x" },
        ],
      ),
    ).toEqual([
      { party: "SUPPLIER", userId: "u-supplier" },
      { party: "BUYER", userId: "" },
      { party: "BUYER", userId: "" },
    ]);
  });

  it("the sample team signs in the template's order; other buyer roles are left to pick", () => {
    const { signers } = suggestTeam([], "u-owner", "u-supplier", [
      "SUPPLIER",
      "FINANCE_APPROVER",
      "CONTRACT_OWNER",
    ]);
    expect(signers).toEqual([
      { party: "SUPPLIER", userId: "u-supplier" },
      { party: "BUYER", userId: "" },
      { party: "BUYER", userId: "u-owner" },
    ]);
  });
});

describe("member roles", () => {
  it("a role of the other party is flagged; the party's own and unknown ones are not", () => {
    expect(isOtherSideRole("SUPPLIER", "BUYER")).toBe(true);
    expect(isOtherSideRole("FINANCE_APPROVER", "SUPPLIER")).toBe(true);
    expect(isOtherSideRole("FINANCE_APPROVER", "BUYER")).toBe(false);
    expect(isOtherSideRole("ORG_ADMIN", "BUYER")).toBe(false);
    expect(isOtherSideRole(undefined, "SUPPLIER")).toBe(false);
  });

  it("a member fits a signing turn of their party, of its role when they have one", () => {
    expect(fitsTurn({ party: "BUYER" }, "FINANCE_APPROVER")).toBe(true);
    expect(
      fitsTurn(
        { party: "BUYER", role: "FINANCE_APPROVER" },
        "FINANCE_APPROVER",
      ),
    ).toBe(true);
    expect(
      fitsTurn({ party: "BUYER", role: "CONTRACT_OWNER" }, "FINANCE_APPROVER"),
    ).toBe(false);
    expect(fitsTurn({ party: "SUPPLIER" }, "CONTRACT_OWNER")).toBe(false);
  });

  it("the sample team names the buyer contract owner and the supplier supplier", () => {
    const { rows } = suggestTeam(
      [{ sequence: 1, eventTypes: ["DELIVERY"] }],
      "u-owner",
      "u-supplier",
    );
    expect(rows.map((row) => row.role)).toEqual(["CONTRACT_OWNER", "SUPPLIER"]);
  });
});

describe("missingApprovalRoles", () => {
  const owner = { party: "BUYER" as const, role: "CONTRACT_OWNER" };
  const needs = [{ approval: "CONTRACT" }, { approval: "NONE" }];

  it("names the policy's roles no buyer member holds", () => {
    expect(missingApprovalRoles([owner], "FINANCE_PLUS_OWNER", needs)).toEqual([
      "FINANCE_APPROVER",
    ]);
    expect(
      missingApprovalRoles(
        [owner, { party: "SUPPLIER", role: "FINANCE_APPROVER" }],
        "FINANCE_PLUS_OWNER",
        needs,
      ),
    ).toEqual(["FINANCE_APPROVER"]);
    expect(
      missingApprovalRoles(
        [owner, { party: "BUYER", role: "FINANCE_APPROVER" }],
        "FINANCE_PLUS_OWNER",
        needs,
      ),
    ).toEqual([]);
  });

  it("needs nobody under the automatic policy or when every milestone waives approval", () => {
    expect(missingApprovalRoles([], "AUTO_IF_ALL_CONDITIONS", needs)).toEqual(
      [],
    );
    expect(
      missingApprovalRoles([], "DUAL_APPROVAL", [{ approval: "NONE" }]),
    ).toEqual([]);
  });
});

describe("canExecute", () => {
  it("leaves a milestone to the party whose documents complete it, any party when it has none", () => {
    const delivery = { eventTypes: ["DELIVERY" as const, "INVOICE" as const] };
    expect(canExecute("SUPPLIER", delivery)).toBe(true);
    expect(canExecute("BUYER", delivery)).toBe(false);
    expect(canExecute("BUYER", { eventTypes: ["ACCEPTANCE"] })).toBe(true);
    expect(canExecute("SUPPLIER", { eventTypes: [] })).toBe(true);
  });
});

describe("dutiesFor", () => {
  const milestones = [
    { sequence: 1, eventTypes: ["CONTRACT_SIGNED" as const] },
    { sequence: 2, eventTypes: ["DELIVERY" as const, "INVOICE" as const] },
    { sequence: 3, eventTypes: [] },
    { sequence: 4, eventTypes: ["ACCEPTANCE" as const], approval: "NONE" },
  ];
  const sideOf = (type: string) =>
    (
      ({
        CONTRACT_SIGNED: "BUYER",
        DELIVERY: "SUPPLIER",
        INVOICE: "SUPPLIER",
        ACCEPTANCE: "BUYER",
      }) as const
    )[type] as "BUYER" | "SUPPLIER";

  it("the supplier carries out and documents the milestones with the supplier's documents", () => {
    expect(
      dutiesFor(
        "SUPPLIER",
        "SUPPLIER",
        milestones,
        "FINANCE_PLUS_OWNER",
        sideOf,
      ),
    ).toEqual({
      executes: [2],
      approves: [],
      eventTypes: ["DELIVERY", "INVOICE"],
    });
  });

  it("the owner only approves: execution lets no owner submit evidence", () => {
    expect(
      dutiesFor(
        "CONTRACT_OWNER",
        "BUYER",
        milestones,
        "SINGLE_BUYER_APPROVAL",
        sideOf,
      ),
    ).toEqual({ executes: [], approves: [1, 2, 3], eventTypes: [] });
  });

  it("the contract officer carries out and documents the buyer's milestones", () => {
    expect(
      dutiesFor(
        "LEGAL_REVIEWER",
        "BUYER",
        milestones,
        "FINANCE_PLUS_OWNER",
        sideOf,
      ),
    ).toEqual({
      executes: [1, 3, 4],
      approves: [],
      eventTypes: ["CONTRACT_SIGNED", "ACCEPTANCE"],
    });
  });

  it("an approver the policy names approves every milestone that needs approval", () => {
    expect(
      dutiesFor(
        "FINANCE_APPROVER",
        "BUYER",
        milestones,
        "FINANCE_PLUS_OWNER",
        sideOf,
      ),
    ).toEqual({ executes: [], approves: [1, 2, 3], eventTypes: [] });
    // A policy without that role, or approving by itself, gives them nothing to approve.
    expect(
      dutiesFor(
        "FINANCE_APPROVER",
        "BUYER",
        milestones,
        "DUAL_APPROVAL",
        sideOf,
      )?.approves,
    ).toEqual([]);
    expect(
      dutiesFor(
        "CONTRACT_OWNER",
        "BUYER",
        milestones,
        "AUTO_IF_ALL_CONDITIONS",
        sideOf,
      )?.approves,
    ).toEqual([]);
  });

  it("leaves an unknown or missing role alone", () => {
    expect(
      dutiesFor(undefined, "BUYER", milestones, "FINANCE_PLUS_OWNER"),
    ).toBeUndefined();
    expect(
      dutiesFor("CFO", "BUYER", milestones, "FINANCE_PLUS_OWNER"),
    ).toBeUndefined();
  });
});

describe("step 3 by milestone", () => {
  const sideOf = (type: string) =>
    (type === "DELIVERY" || type === "INVOICE" ? "SUPPLIER" : "BUYER") as
      "BUYER" | "SUPPLIER";
  const delivery = { sequence: 2, eventTypes: ["DELIVERY", "INVOICE"] };
  const acceptance = { sequence: 3, eventTypes: ["ACCEPTANCE"] };
  const rows = [
    {
      userId: "u-owner",
      party: "BUYER" as const,
      role: "CONTRACT_OWNER",
      executes: [3],
      approves: [],
      eventTypes: ["ACCEPTANCE"],
    },
    {
      userId: "u-fin",
      party: "BUYER" as const,
      role: "FINANCE_APPROVER",
      executes: [],
      approves: [2],
      eventTypes: [],
    },
    {
      userId: "u-sup",
      party: "SUPPLIER" as const,
      role: "SUPPLIER",
      executes: [],
      approves: [],
      eventTypes: [],
    },
  ];

  it("says who is on a milestone, and that it is staffed once someone carries it out and its approvers are held", () => {
    expect(coverageOf(delivery, rows, "FINANCE_PLUS_OWNER")).toEqual({
      executors: [],
      approvers: [1],
      needsApproval: true,
      approvingRoles: [
        { role: "CONTRACT_OWNER", holders: [0] },
        { role: "FINANCE_APPROVER", holders: [1] },
      ],
      needsExecutor: true,
      needsApprover: false,
      executingApprovers: [],
      selfApproved: false,
      complete: false,
    });
    // Carried out, but nobody holds the level-2 role: it could never be approved.
    expect(coverageOf(acceptance, rows, "DUAL_APPROVAL")).toMatchObject({
      executors: [0],
      needsExecutor: false,
      needsApprover: true,
      selfApproved: false,
      complete: false,
    });
    // Approving by itself, the milestone only needs someone to carry it out.
    expect(
      coverageOf(acceptance, rows, "AUTO_IF_ALL_CONDITIONS"),
    ).toMatchObject({
      executors: [0],
      needsApproval: false,
      complete: true,
    });
    expect(
      coverageOf({ ...acceptance, approval: "NONE" }, rows, "DUAL_APPROVAL")
        .complete,
    ).toBe(true);
  });

  it("does not count a row with a blank user as holding a role or carrying a milestone out", () => {
    const blank = {
      userId: " ",
      party: "BUYER" as const,
      role: "CONTRACT_OWNER",
      executes: [3],
      approves: [3],
      eventTypes: [],
    };
    expect(
      coverageOf(acceptance, [blank], "SINGLE_BUYER_APPROVAL"),
    ).toMatchObject({
      executors: [],
      approvers: [],
      approvingRoles: [{ role: "CONTRACT_OWNER", holders: [] }],
      needsExecutor: true,
      needsApprover: true,
      selfApproved: false,
      complete: false,
    });
  });

  it("knows only the Data Pack documents as evaluated by execution and the engine", () => {
    expect(isEvaluated("DELIVERY")).toBe(true);
    expect(isEvaluated("INVOICE")).toBe(true);
    expect(isEvaluated("SITE_REPORT")).toBe(false);
  });

  it("says when the only approver by role also carries the milestone out (BR-A07 by role)", () => {
    // u-owner carries out milestone 3 and is its only approver: approving their own work alone.
    expect(coverageOf(acceptance, rows, "SINGLE_BUYER_APPROVAL")).toMatchObject(
      {
        executingApprovers: [0],
        selfApproved: true,
        complete: false,
      },
    );
    // A second role held by someone else approves it too: allowed, and said.
    expect(coverageOf(acceptance, rows, "FINANCE_PLUS_OWNER")).toMatchObject({
      executingApprovers: [0],
      selfApproved: false,
      complete: true,
    });
  });

  it("names the role approvers, and a custom milestone is approved by the owner even under AUTO", () => {
    const owner = { ...rows[0], role: "CONTRACT_OWNER" };
    const custom = { sequence: 3, type: "OTHER", eventTypes: [] };
    expect(
      coverageOf(custom, [owner, ...rows.slice(1)], "AUTO_IF_ALL_CONDITIONS"),
    ).toMatchObject({
      needsApproval: true,
      approvingRoles: [{ role: "CONTRACT_OWNER", holders: [0] }],
    });
    // Switched off, a custom milestone still waits on approval, as the service asks.
    expect(
      coverageOf(
        { ...custom, approval: "NONE" },
        rows,
        "DUAL_APPROVAL",
      ).approvingRoles.map((r) => r.role),
    ).toEqual(["CONTRACT_OWNER", "SECONDARY_APPROVER"]);
  });

  it("adds and removes a milestone's executor with the documents of their side", () => {
    const added = setExecutor(
      rows,
      2,
      delivery,
      true,
      [delivery, acceptance],
      sideOf,
    );
    expect(added[2]).toMatchObject({
      executes: [2],
      eventTypes: ["DELIVERY", "INVOICE"],
    });
    const removed = setExecutor(
      added,
      2,
      delivery,
      false,
      [delivery, acceptance],
      sideOf,
    );
    expect(removed[2]).toMatchObject({ executes: [], eventTypes: [] });
    // Documents another milestone of theirs still needs stay.
    const owner = setExecutor(
      rows,
      0,
      { sequence: 4, eventTypes: ["ACCEPTANCE"] },
      true,
      [acceptance],
      sideOf,
    );
    const back = setExecutor(
      owner,
      0,
      { sequence: 4, eventTypes: ["ACCEPTANCE"] },
      false,
      [acceptance],
      sideOf,
    );
    expect(back[0].eventTypes).toEqual(["ACCEPTANCE"]);
  });

  it("adds and removes an approver", () => {
    expect(setApprover(rows, 0, 2, true)[0].approves).toEqual([2]);
    expect(setApprover(rows, 1, 2, false)[1].approves).toEqual([]);
  });
});

describe("runGaps", () => {
  const milestones = [
    { sequence: 1, eventTypes: ["CONTRACT_SIGNED" as const] },
    { sequence: 2, eventTypes: ["DELIVERY" as const] },
    { sequence: 3, eventTypes: ["ACCEPTANCE" as const] },
  ];
  const row = (
    userId: string,
    party: "BUYER" | "SUPPLIER",
    role: string | undefined,
    executes: number[],
  ) => ({ userId, party, role, executes });

  it("names what would leave the signed contract stuck", () => {
    // The owner doing the buyer's acceptance cannot submit it; nobody pays.
    expect(
      runGaps(
        [
          row("u-owner", "BUYER", "CONTRACT_OWNER", [1, 3]),
          row("u-sup", "SUPPLIER", "SUPPLIER", [2]),
        ],
        milestones,
      ),
    ).toEqual({ payer: true, submitters: [{ sequence: 3, party: "BUYER" }] });
  });

  it("is clear with a contract officer, a supplier and a finance approver", () => {
    expect(
      runGaps(
        [
          row("u-owner", "BUYER", "CONTRACT_OWNER", []),
          row("u-legal", "BUYER", "LEGAL_REVIEWER", [1, 3]),
          row("u-fin", "BUYER", "FINANCE_APPROVER", []),
          row("u-sup", "SUPPLIER", undefined, [2]),
        ],
        milestones,
      ),
    ).toEqual({ payer: false, submitters: [] });
  });
});
