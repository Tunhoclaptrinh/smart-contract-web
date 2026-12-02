import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import i18n from "i18next";
import { renderWithApp } from "@/test/render";
import GuidePage from "./GuidePage";

function openTopic(path: string) {
  return renderWithApp(
    <Routes>
      <Route path="/guide/:topic?" element={<GuidePage />} />
    </Routes>,
    { path },
  );
}

describe("guide", () => {
  it("loads the localized integrity instructions", async () => {
    await i18n.changeLanguage("en");
    openTopic("/guide/integrity");
    expect(
      await screen.findByRole("link", { name: /integrity/i }),
    ).toHaveAttribute("href", "/integrity");
  });

  it("shows Getting started for an unknown topic", async () => {
    await i18n.changeLanguage("en");
    openTopic("/guide/no-topic");
    expect(
      await screen.findByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
  });
});
