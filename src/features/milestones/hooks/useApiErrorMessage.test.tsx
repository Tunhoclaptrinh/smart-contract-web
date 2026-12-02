import { App, Button } from "antd";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ApiError } from "@scw/api-client";
import { renderWithApp } from "@/test/render";
import i18n from "@/i18n";
import "../i18n";
import { useApiErrorMessage } from "./useApiErrorMessage";
function Trigger({ problem }: { problem: unknown }) {
  const failed = useApiErrorMessage();
  return <Button onClick={() => void failed(problem)}>Trigger failure</Button>;
}
describe("workflow problem messages", () => {
  for (const [problem, key] of [
    [new Error("secret raw detail"), "errors.UNKNOWN"],
    [new ApiError(500, "UNMAPPED_CODE", "secret raw detail"), "errors.UNKNOWN"],
    [
      new ApiError(403, "NO_MATRIX_GRANT", "secret raw detail"),
      "restore.permissionDenied",
    ],
    [
      new ApiError(409, "STATE_CONFLICT", "secret raw detail"),
      "restore.conflict",
    ],
  ] as const)
    it(`translates ${key} without leaking server detail`, async () => {
      renderWithApp(
        <App>
          <Trigger problem={problem} />
        </App>,
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Trigger failure" }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(
            i18n.t(key, {
              ns: key.startsWith("restore") ? "milestones" : "domain",
            }),
          ),
        ).toBeVisible(),
      );
      expect(screen.queryByText("secret raw detail")).not.toBeInTheDocument();
    });
});
