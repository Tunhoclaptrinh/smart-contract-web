import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useTranslation } from "react-i18next";
import { renderWithApp, testUser } from "@/test/render";
import ExceptionQueuePage from "./ExceptionQueuePage";

describe("exception queue", () => {
  it("shows the unavailable state for an authorized user", () => {
    function Page() {
      const { t } = useTranslation("audit");
      return (
        <>
          <span data-testid="expected">{t("exceptions.unavailable")}</span>
          <ExceptionQueuePage />
        </>
      );
    }
    renderWithApp(<Page />, {
      user: testUser({ permissions: ["exceptions:read"] }),
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      screen.getByTestId("expected").textContent ?? "",
    );
  });

  it("blocks users without the read permission", () => {
    renderWithApp(<ExceptionQueuePage />);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});
