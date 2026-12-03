import { act, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { permissionMatrixKey } from "@/shared/api/permissions.api";
import { signedIn } from "@/shared/state/sessionSlice";
import sample from "../test/decision-fixture.json";
import { useLatestDecision } from "./useLatestDecision";

const user = testUser({ permissions: ["engine:read"] });

function Probe() {
  const latest = useLatestDecision("m-live");
  return (
    <>
      <output data-testid="decision-data">
        {latest.data?.evaluationId ?? "hidden"}
      </output>
      <button onClick={() => void latest.refetch()}>Refresh decision</button>
    </>
  );
}

it("does not reuse another organization's cached decision", async () => {
  let calls = 0;
  server.use(
    http.get("*/api/v1/decisions/m-live", () =>
      ++calls === 1 ? ok(sample) : fail(404, "DECISION_NOT_FOUND"),
    ),
  );
  const view = renderWithApp(<Probe />, { user });
  expect(await screen.findByText(sample.evaluationId)).toBeVisible();
  act(() => {
    view.store.dispatch(signedIn({ ...user, organizationId: "another-org" }));
  });
  await waitFor(() => expect(calls).toBe(2));
  expect(screen.getByTestId("decision-data")).toHaveTextContent("hidden");
});

it("hides cached data as soon as engine:read is revoked", async () => {
  let calls = 0;
  server.use(
    http.get("*/api/v1/decisions/m-live", () => {
      calls++;
      return ok(sample);
    }),
  );
  const view = renderWithApp(<Probe />, { user });
  await screen.findByText(sample.evaluationId);
  act(() => {
    view.client.setQueryData(permissionMatrixKey(user.id), {
      version: 2,
      roles: [user.role],
      maxScope: { [user.role]: "org" },
      modules: [],
    });
  });
  await waitFor(() =>
    expect(screen.getByTestId("decision-data")).toHaveTextContent("hidden"),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh decision" }),
  );
  expect(calls).toBe(1);
});

it("hides a cached result when the server subsequently denies the read", async () => {
  let denied = false;
  server.use(
    http.get("*/api/v1/decisions/m-live", () =>
      denied ? fail(403, "PERMISSION_DENIED") : ok(sample),
    ),
  );
  const view = renderWithApp(<Probe />, { user });
  await screen.findByText(sample.evaluationId);
  denied = true;
  await act(async () => {
    await view.client.invalidateQueries({ queryKey: ["decision-latest"] });
  });
  await waitFor(() =>
    expect(screen.getByTestId("decision-data")).toHaveTextContent("hidden"),
  );
});
