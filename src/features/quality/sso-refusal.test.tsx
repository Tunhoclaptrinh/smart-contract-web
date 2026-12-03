import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import OAuthCallbackPage from "@/shared/auth/OAuthCallbackPage";
import { renderWithApp } from "@/test/render";

// Identity sends every OAuth refusal back to /auth/callback?error=<CODE> (never a JSON page).
function callback(search: string) {
  renderWithApp(
    <Routes>
      <Route path="/auth/callback" element={<OAuthCallbackPage />} />
    </Routes>,
    { user: null, path: `/auth/callback${search}` },
  );
}

describe("SSO refusals sent back by identity", () => {
  it("explains a refusal on the provider's page and offers the way back", async () => {
    callback("?error=OAUTH_ACCESS_DENIED");
    expect(await screen.findByTestId("auth-error")).toHaveTextContent(
      "từ chối cấp quyền",
    );
    expect(screen.getByTestId("oauth-back-login")).toBeInTheDocument();
  });

  it.each([
    ["INVALID_OAUTH_STATE", "hết hạn hoặc không hợp lệ"],
    ["OAUTH_EMAIL_UNVERIFIED", "chưa được xác minh"],
    ["PROVIDER_DISABLED", "chưa được bật"],
  ])("translates %s", async (code, text) => {
    callback(`?error=${code}`);
    expect(await screen.findByTestId("auth-error")).toHaveTextContent(text);
  });
});
