import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { server, http, ok, fail } from "@/test/server";
import { SignaturePositionsPage } from "./SignaturePositionsPage";
import { SigningFlowPage, stepState } from "./SigningFlowPage";
import { SigningMethodPage } from "./SigningMethodPage";
import { DevicePage } from "./DevicePage";
import { SignatureVerificationPage } from "./SignatureVerificationPage";
import PublicVerificationPage from "./PublicVerificationPage";
import { CreateSigningSessionPage } from "./CreateSigningSessionPage";
import { signatureCheck } from "../components/SignatureCard";
import { assertSlots, documentSlots } from "../lib/default-slots";
import { fit } from "../lib/signature-layout";
import { canSignStep, isDeviceCode, isSha256 } from "../lib/ui";
import { positionsToSlots, stepView } from "../api/signingConfig.api";
import { signingKeys } from "../api/signingConfig.api";
import type { SigningSession } from "../transport";
import type { SigningOverview } from "../types";

// Only PDF.js rendering is replaced: API calls and workflow errors still go through MSW.
vi.mock("../lib/pdf", () => ({
  openSigningPdf: async () => ({
    numPages: 1,
    getPage: async () => ({ getViewport: () => ({ width: 520, height: 620 }) }),
    loadingTask: { destroy: async () => undefined },
  }),
}));
vi.mock("@/shared/ui/PdfPageImage", () => ({
  PdfPageImage: ({ onReady }: { onReady?: (ready: boolean) => void }) => {
    useEffect(() => {
      onReady?.(true);
    }, [onReady]);
    return <div data-testid="real-pdf-page" />;
  },
}));

const hash = "a".repeat(64);
let session: SigningSession;
const permissions = [
  "signing:sign",
  "signing:verify",
  "documents:read",
  "documents:download",
  "documents:upload",
  "contracts:read",
];
function mount(page: React.ReactElement, route: string, path: string) {
  return renderWithApp(
    <Routes>
      <Route path={route} element={page} />
      <Route path="*" element={<div>destination</div>} />
    </Routes>,
    { user: testUser({ permissions }), path },
  );
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  session = {
    id: "S1",
    contractId: "C1",
    organizationId: "B010",
    documentId: "D1",
    documentSha256: hash,
    status: "IN_PROGRESS",
    digitalSignatureRequired: true,
    steps: [
      {
        stepNo: 1,
        signerUserId: "u-owner",
        signerName: "An",
        organizationId: "B010",
        party: "BUYER",
        status: "CURRENT",
        signedAt: null,
        method: null,
      },
      {
        stepNo: 2,
        signerUserId: "u-supplier",
        signerName: "Hà",
        organizationId: "S015",
        party: "SUPPLIER",
        status: "WAITING",
        signedAt: null,
        method: null,
      },
    ],
  };
  server.use(
    http.get("*/api/v1/signing-sessions", () =>
      ok([{ id: "S1", contractId: "C1", title: "Hợp đồng thử nghiệm" }]),
    ),
    http.get("*/api/v1/signing-sessions/contracts/C1/setup", () =>
      ok({
        title: "Hợp đồng thử nghiệm",
        status: "AGREED",
        documentId: "D1",
        signers: session.steps,
      }),
    ),
    http.get("*/api/v1/signing-sessions/:id", () => ok(session)),
    http.get("*/api/v1/contracts/C1", () =>
      ok({ id: "C1", title: "Hợp đồng thử nghiệm", supplierId: "S015" }),
    ),
    http.get("*/api/v1/documents/D1", () =>
      ok({
        id: "D1",
        name: "contract.pdf",
        sha256: hash,
        frozen: false,
        sealed: false,
        signaturePositions: [
          {
            signerUserId: "u-owner",
            page: 1,
            x: 0.05,
            y: 0.75,
            width: 0.35,
            height: 0.12,
          },
          {
            signerUserId: "u-supplier",
            page: 1,
            x: 0.55,
            y: 0.75,
            width: 0.35,
            height: 0.12,
          },
        ],
      }),
    ),
  );
});

describe("signature positions", () => {
  it("shows the account's name in placements instead of the raw owner ID", async () => {
    session.steps[0].signerName = "u-owner";
    const { store } = mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    await screen.findByTestId("positions-save");
    expect(screen.getAllByText(/Nguyễn Văn An/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/u-owner/)).not.toBeInTheDocument();
    expect(store.getState().session.user?.id).toBe("u-owner");
  });
  it("reuses CodeCash suggestions without overlapping known text or leaving the page", () => {
    const pages = [
      {
        pageNo: 1,
        width: 520,
        height: 800,
        blockedZones: [{ x: 0, y: 0, w: 520, h: 500 }],
        heading: "ARTICLE_14" as const,
        textLineCount: 0,
        hasSignatureBlock: false,
        blocks: [],
      },
    ];
    const slots = documentSlots(pages, 2);
    expect(Object.values(slots).filter(Boolean)).toHaveLength(2);
    expect(() => assertSlots(slots, pages, 2, true)).not.toThrow();
  });
  it("keeps the same PDF when live updates refresh an unsaved layout", async () => {
    const generate = vi.fn(() => ok({ id: "D1" }));
    server.use(
      http.get("*/api/v1/signing-sessions/contracts/C1/setup", () =>
        ok({ status: "AGREED", signers: session.steps }),
      ),
      http.post("*/api/v1/signing-sessions/contracts/C1/document", generate),
    );
    const { client } = mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    await screen.findByTestId("positions-save");
    await client.invalidateQueries({ queryKey: signingKeys.config("C1") });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("positions-save")).toBeEnabled();
  });
  it("clamps a dragged rectangle to the page", () => {
    expect(fit({ page: 1, x: -10, y: 700, w: 120, h: 50 })).toEqual({
      page: 1,
      x: 0,
      y: 570,
      w: 120,
      h: 50,
    });
  });
  it("converts normalized service positions to the actual page aspect ratio", () => {
    const steps = session.steps.map((s) => stepView(s, 2));
    const pages = [{ pageNo: 1, height: 1000 }];
    const slots = positionsToSlots(
      {
        signaturePositions: [
          {
            signerUserId: "u-owner",
            page: 1,
            x: 0.1,
            y: 0.2,
            width: 0.3,
            height: 0.1,
          },
        ],
      },
      steps,
      pages as Parameters<typeof positionsToSlots>[2],
    );
    expect(slots[1]).toMatchObject({ x: 52, y: 200, w: 156, h: 100 });
    expect(slots[2]).toBeNull();
  });
  it("loads PDF placements and both assigned signers through the API", async () => {
    mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    expect(await screen.findByTestId("positions-save")).toBeEnabled();
    expect(screen.getAllByText(/An/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("real-pdf-page")).toBeInTheDocument();
  });
  it("suggests positions on the displayed PDF without silently generating another document", async () => {
    const generate = vi.fn(() => fail(500, "REQUEST_FAILED"));
    server.use(
      http.post("*/api/v1/signing-sessions/contracts/C1/document", generate),
    );
    mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    await userEvent.click(await screen.findByTestId("positions-suggest"));
    await waitFor(() =>
      expect(screen.getByTestId("positions-save")).toBeEnabled(),
    );
    expect(generate).not.toHaveBeenCalled();
  });
  it("shows a business error when the contract is not agreed", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/contracts/C1/setup", () =>
        ok({ status: "IN_REVIEW", signers: [] }),
      ),
    );
    mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Hai bên cần thống nhất",
    );
  });
  it("keeps the document identity when saving and shows rejected overlaps", async () => {
    const save = vi.fn(() => fail(400, "SLOT_OVERLAP"));
    server.use(http.put("*/api/v1/documents/D1/signature-positions", save));
    mount(
      <SignaturePositionsPage />,
      "/contracts/:contractId/sign-positions",
      "/contracts/C1/sign-positions",
    );
    await userEvent.click(await screen.findByTestId("positions-save"));
    await userEvent.click(
      await screen.findByTestId("positions-preview-confirm"),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(
      await screen.findByText("Các vùng ký bị chồng lấn."),
    ).toBeInTheDocument();
  });
});

describe("signing sequence", () => {
  it("shows the saved history of an old sample whose source contract is gone", async () => {
    session.contractSnapshot = {
      contract: { title: "Phiên mẫu cũ", valueVnd: "1000000" },
    };
    server.use(
      http.get("*/api/v1/contracts/C1", () => fail(404, "RECORD_NOT_FOUND")),
    );
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(await screen.findByText("Phiên mẫu cũ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ký ngay" })).toBeDisabled();
    expect(screen.getByText(/Đây là phiên ký mẫu cũ/)).toBeInTheDocument();
  });
  it("does not block the sequence when document metadata is unavailable", async () => {
    const documentRequest = vi.fn(() => fail(503, "REQUEST_FAILED"));
    server.use(http.get("*/api/v1/documents/D1", documentRequest));
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(
      await screen.findByRole("link", { name: "Ký ngay" }),
    ).toHaveAttribute("href", "/contracts/C1/signing/1");
    expect(documentRequest).not.toHaveBeenCalled();
  });
  it("does not treat denied contract access as a missing legacy contract", async () => {
    server.use(http.get("*/api/v1/contracts/C1", () => fail(403, "FORBIDDEN")));
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "chưa được cấp quyền",
    );
    expect(
      screen.queryByText(/Đây là phiên ký mẫu cũ/),
    ).not.toBeInTheDocument();
  });
  it("identifies the current caller's step without changing server state", () => {
    expect(
      stepState(stepView(session.steps[0], 2), {
        myStepNo: 1,
      } as SigningOverview),
    ).toBe("MINE");
  });
  it("renders both signing steps from MSW", async () => {
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(await screen.findByText("Hợp đồng thử nghiệm")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ký ngay" })).toHaveAttribute(
      "href",
      "/contracts/C1/signing/1",
    );
  });
  it("disables signing and explains why when another signer is current", async () => {
    session.steps[0].status = "SIGNED";
    session.steps[1].status = "CURRENT";
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    const button = await screen.findByRole("button", { name: "Ký ngay" });
    expect(button).toBeDisabled();
    await userEvent.hover(button.parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "chưa ký xong",
    );
  });
  it("offers verification when all signatures are recorded", async () => {
    session.steps.forEach((step) => {
      step.status = "SIGNED";
    });
    session.status = "COMPLETED";
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(
      await screen.findByRole("link", { name: "Xem kết quả kiểm tra chữ ký" }),
    ).toHaveAttribute("href", "/verify/C1");
  });
  it("shows missing sessions as a business error", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        fail(404, "SIGNING_NOT_FOUND"),
      ),
    );
    mount(
      <SigningFlowPage />,
      "/contracts/:contractId/signing",
      "/contracts/C1/signing",
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Chưa có phiên ký",
    );
    expect(screen.getByRole("link", { name: "Tạo phiên ký" })).toHaveAttribute(
      "href",
      "/signing/new?contract=C1",
    );
  });
});

describe("signing method", () => {
  it("keeps the CodeCash consent panel with the frozen rule set", async () => {
    session.contractSnapshot = {
      ruleSet: { id: "R_GOODS_STD", version: "1.0.0" },
    };
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    expect(await screen.findByTestId("signing-subject")).toHaveTextContent(
      hash,
    );
    expect(screen.getByTestId("signing-subject")).toHaveTextContent(
      "R_GOODS_STD",
    );
    expect(screen.getByTestId("signing-subject")).toHaveTextContent("1.0.0");
  });
  it("shows the CodeCash waiting panel and corner device for a pending request", async () => {
    server.use(
      http.post("*/api/v1/signing-sessions/S1/steps/1/sign", () =>
        ok({ status: "PENDING_PROVIDER" }, { status: 202 }),
      ),
      http.get("*/api/v1/signing-sessions/S1/steps/1/challenge", () =>
        ok({
          status: "PENDING",
          code: "1234",
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
      ),
    );
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    await userEvent.click(
      await screen.findByRole("checkbox", {
        name: "Xác nhận trên thiết bị mô phỏng",
      }),
    );
    await userEvent.click(screen.getByTestId("sign-now"));
    await waitFor(() =>
      expect(screen.getByTestId("remote-code")).toHaveTextContent("1 2 3 4"),
    );
    expect(screen.getByTestId("remote-cancel")).toBeDisabled();
    expect(screen.getByTestId("remote-resend")).toBeDisabled();
    await userEvent.click(screen.getByTestId("signing-dock-toggle"));
    expect(await screen.findByTestId("signing-dock-panel")).toBeInTheDocument();
    expect(screen.getByTestId("signing-dock-qr")).toBeInTheDocument();
  });
  it("prevents signing a legacy session whose contract is no longer available", async () => {
    server.use(
      http.get("*/api/v1/contracts/C1", () => fail(404, "RECORD_NOT_FOUND")),
    );
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    expect(await screen.findByTestId("sign-now")).toBeDisabled();
    expect(screen.getByText(/Đây là phiên ký mẫu cũ/)).toBeInTheDocument();
  });
  it("requires the assigned signer, current step and active session", () => {
    expect(canSignStep(session, 1, "u-owner")).toBe(true);
    expect(canSignStep(session, 2, "u-owner")).toBe(false);
    expect(
      canSignStep({ ...session, status: "CHANGES_REQUIRED" }, 1, "u-owner"),
    ).toBe(false);
  });
  it("loads digital methods and hides image signing for a digital contract", async () => {
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    expect(await screen.findAllByRole("radio")).toHaveLength(3);
    expect(screen.getByTestId("sign-now")).toBeEnabled();
  });
  it("sends the selected method, frozen hash and idempotency key", async () => {
    let input: unknown;
    server.use(
      http.post(
        "*/api/v1/signing-sessions/S1/steps/1/sign",
        async ({ request }) => {
          input = await request.json();
          expect(request.headers.get("Idempotency-Key")).toBeTruthy();
          return ok({ status: "SIGNED", session });
        },
      ),
    );
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    const radios = await screen.findAllByRole("radio");
    await userEvent.click(radios[1]);
    await userEvent.click(screen.getByTestId("sign-now"));
    await waitFor(() =>
      expect(input).toEqual({
        method: "VNPT_SMARTCA",
        documentSha256: hash,
        deviceApproval: false,
      }),
    );
  });
  it("shows document changes returned by the signing backend", async () => {
    server.use(
      http.post("*/api/v1/signing-sessions/S1/steps/1/sign", () =>
        fail(409, "DOCUMENT_CHANGED"),
      ),
    );
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/1",
    );
    await userEvent.click(await screen.findByTestId("sign-now"));
    expect(
      await screen.findByText(
        "Nội dung tài liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi ký.",
      ),
    ).toBeInTheDocument();
  });
  it("disables signing if a user opens someone else's signing URL", async () => {
    mount(
      <SigningMethodPage />,
      "/contracts/:contractId/signing/:stepNo",
      "/contracts/C1/signing/2",
    );
    expect(await screen.findByTestId("sign-now")).toBeDisabled();
  });
});

describe("create signing session", () => {
  beforeEach(() =>
    server.use(
      http.get("*/api/v1/contracts", ({ request }) => {
        expect(new URL(request.url).searchParams.get("status")).toBe("AGREED");
        return ok({
          items: [
            {
              id: "C1",
              code: "C1",
              title: "Hợp đồng đã thống nhất",
              valueVnd: "1000000",
              state: "AGREED",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
        });
      }),
    ),
  );
  it("lists only the server-filtered agreed contracts and explains creation", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText("Hợp đồng đã thống nhất"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Phiên ký được tạo sau khi bạn xác nhận/),
    ).toBeInTheDocument();
  });
  it("opens the position editor from the selected contract", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    const contractLink = await screen.findByRole("link", {
      name: "Đặt vị trí chữ ký",
    });
    expect(contractLink).toHaveAttribute(
      "href",
      "/contracts/C1/sign-positions",
    );
    await userEvent.click(contractLink);
    expect(await screen.findByText("destination")).toBeInTheDocument();
  });
  it("accepts a contract code and opens its position editor", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    await userEvent.type(screen.getByLabelText("Mã hợp đồng"), "C2");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Đặt vị trí chữ ký" })[0],
    );
    expect(await screen.findByText("destination")).toBeInTheDocument();
  });
  it("explains how to get ready when no agreed contract exists", async () => {
    server.use(
      http.get("*/api/v1/contracts", () =>
        ok({ items: [], total: 0, page: 1, pageSize: 10 }),
      ),
    );
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText(/Chưa có hợp đồng sẵn sàng/),
    ).toBeInTheDocument();
  });
  it("shows permission errors instead of inventing ready contracts", async () => {
    server.use(http.get("*/api/v1/contracts", () => fail(403, "FORBIDDEN")));
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText(
        "Bạn chưa được cấp quyền thực hiện thao tác này.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Hợp đồng đã thống nhất"),
    ).not.toBeInTheDocument();
  });
});

describe("signing device", () => {
  it("automatically finds the caller's pending request like the original phone screen", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions", () =>
        ok([
          {
            id: "S1",
            contractId: "C1",
            title: "Hợp đồng thử nghiệm",
            status: "IN_PROGRESS",
            userStepStatus: "CURRENT",
          },
        ]),
      ),
    );
    mount(<DevicePage />, "/device", "/device");
    await waitFor(() =>
      expect(screen.getByTestId("device-code")).toHaveTextContent("1234"),
    );
  });
  it("keeps the original idle phone, certificate and history areas without fake credentials", async () => {
    mount(<DevicePage />, "/device", "/device");
    expect(await screen.findByTestId("device-idle")).toBeInTheDocument();
    expect(screen.getByText("Chứng thư số của thiết bị")).toBeInTheDocument();
    expect(screen.queryByText("123456")).not.toBeInTheDocument();
  });
  beforeEach(() =>
    server.use(
      http.get("*/api/v1/signing-sessions/S1/steps/1/challenge", () =>
        ok({
          status: "PENDING",
          code: "1234",
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
      ),
    ),
  );
  it("accepts exactly four digits", () => {
    expect(isDeviceCode("1234")).toBe(true);
    expect(isDeviceCode("123456")).toBe(false);
    expect(isDeviceCode("abcd")).toBe(false);
  });
  it("opens a specific request from the device form", async () => {
    mount(<DevicePage />, "/device", "/device");
    await userEvent.type(
      screen.getByLabelText("Mã phiên ký hoặc hợp đồng"),
      "S1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mở thiết bị ký" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("device-code")).toHaveTextContent("1234"),
    );
  });
  it("submits the challenge code and waits for backend completion", async () => {
    server.use(
      http.post("*/api/v1/signing-sessions/S1/steps/1/challenge", () =>
        ok({ status: "APPROVED" }),
      ),
    );
    mount(<DevicePage />, "/device", "/device?session=S1&step=1");
    await screen.findByText("1234");
    await userEvent.type(
      screen.getByLabelText("Nhập mã xác nhận bốn chữ số"),
      "1234",
    );
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận mã" }));
    expect(
      await screen.findByText(
        "Đã xác nhận mã. Đang chờ backend hoàn tất chữ ký.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Backend đã xác nhận chữ ký hoàn tất."),
    ).not.toBeInTheDocument();
  });
  it("shows an invalid confirmation code without claiming signing succeeded", async () => {
    server.use(
      http.post("*/api/v1/signing-sessions/S1/steps/1/challenge", () =>
        fail(422, "DEVICE_CODE_INVALID"),
      ),
    );
    mount(<DevicePage />, "/device", "/device?session=S1&step=1");
    await screen.findByText("1234");
    await userEvent.type(
      screen.getByLabelText("Nhập mã xác nhận bốn chữ số"),
      "0000",
    );
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận mã" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("không đúng");
  });
  it("shows a missing simulator as unavailable", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/S1/steps/1/challenge", () =>
        fail(409, "DEVICE_APPROVAL_UNAVAILABLE"),
      ),
    );
    mount(<DevicePage />, "/device", "/device?session=S1&step=1");
    expect(await screen.findByRole("alert")).toHaveTextContent("chưa cấu hình");
    expect(screen.getByRole("button", { name: "Xác nhận mã" })).toBeDisabled();
  });
});

describe("signature verification", () => {
  it("does not mark an expired certificate as valid even when its signature bytes match", () => {
    expect(
      signatureCheck(session.steps[0], {
        id: "V1",
        status: "REJECTED",
        documentId: "D1",
        signingSessionId: "S1",
        evidence: {
          checkedAt: "2026-12-02",
          contentIntact: true,
          certificateStatus: "EXPIRED",
          mode: "SIMULATED",
          revocationChecked: false,
          timestampVerified: false,
          signatures: [
            { stepNo: 1, signerUserId: "u-owner", cryptoValid: true },
          ],
        },
      }),
    ).toBe("INVALID");
  });
  it("binds each verification result to both the step and the signer", () => {
    expect(
      signatureCheck(session.steps[0], {
        id: "V1",
        status: "VERIFIED",
        documentId: "D1",
        signingSessionId: "S1",
        evidence: {
          checkedAt: "2026-12-02",
          contentIntact: true,
          certificateStatus: "NOT_CHECKED",
          mode: "SIMULATED",
          revocationChecked: false,
          timestampVerified: false,
          signatures: [
            { stepNo: 1, signerUserId: "someone-else", cryptoValid: true },
          ],
        },
      }),
    ).toBe("UNVERIFIED");
  });
  it.each([
    [
      "CERTIFICATE_REVOKED",
      "Chứng thư số đã bị thu hồi và không còn được chấp nhận.",
    ],
    [
      "FUTURE_VERIFICATION_FAILURE",
      "Chưa thể xác nhận chữ ký hợp lệ. Hãy kiểm tra lại tài liệu hoặc liên hệ người quản trị.",
    ],
  ])(
    "explains verification reason %s without displaying the technical code",
    async (reason, message) => {
      server.use(
        http.post("*/api/v1/verifications", () =>
          ok({ id: "V1", status: "VERIFYING" }),
        ),
        http.get("*/api/v1/verifications/V1", () =>
          ok({ id: "V1", status: "REJECTED", reason }),
        ),
      );
      mount(<SignatureVerificationPage />, "/verify/:contractId", "/verify/C1");
      await userEvent.click(
        await screen.findByRole("button", { name: "Xác minh chữ ký" }),
      );
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByText(reason)).not.toBeInTheDocument();
    },
  );
  it("requires a complete hexadecimal SHA-256 digest", () => {
    expect(isSha256(hash)).toBe(true);
    expect(isSha256("not-a-hash")).toBe(false);
  });
  it("loads a session without fabricating verified signatures", async () => {
    mount(<SignatureVerificationPage />, "/verify/:contractId", "/verify/C1");
    expect(await screen.findByTestId("verification-layout")).toHaveTextContent(
      "An",
    );
    expect(screen.getByText("Chưa chạy xác minh")).toBeInTheDocument();
  });
  it("starts a verification and displays the server's result", async () => {
    server.use(
      http.post("*/api/v1/verifications", () =>
        ok({ id: "V1", status: "VERIFYING" }, { status: 202 }),
      ),
      http.get("*/api/v1/verifications/V1", () =>
        ok({
          id: "V1",
          status: "VERIFIED",
          evidence: {
            contentIntact: true,
            certificateStatus: "NOT_CHECKED",
            mode: "SIMULATED",
            revocationChecked: false,
            timestampVerified: false,
            signatures: [],
          },
        }),
      ),
    );
    mount(<SignatureVerificationPage />, "/verify/:contractId", "/verify/C1");
    await userEvent.click(
      await screen.findByRole("button", { name: "Xác minh chữ ký" }),
    );
    expect(
      await screen.findByText("Đã xác minh bằng chứng mô phỏng"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Trạng thái chứng thư: Chưa kiểm tra chứng thư số/),
    ).toHaveLength(2);
    expect(screen.queryByText(/NOT_CHECKED/)).not.toBeInTheDocument();
  });
  it("shows a backend verification error", async () => {
    server.use(
      http.post("*/api/v1/verifications", () => fail(409, "DOCUMENT_CHANGED")),
    );
    mount(<SignatureVerificationPage />, "/verify/:contractId", "/verify/C1");
    await userEvent.click(
      await screen.findByRole("button", { name: "Xác minh chữ ký" }),
    );
    expect(
      await screen.findByText(
        "Nội dung tài liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi ký.",
      ),
    ).toBeInTheDocument();
  });
  it("allows public hash lookup without an authenticated session", async () => {
    server.use(
      http.get("*/api/v1/public/verify", () =>
        ok({ status: "VALID", level: "SIMULATED", contractId: "C1" }),
      ),
    );
    renderWithApp(<PublicVerificationPage />, {
      user: null,
      path: `/public/verify?hash=${hash}`,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Xác minh chữ ký" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "bằng chứng ký mô phỏng hợp lệ",
    );
  });
});
