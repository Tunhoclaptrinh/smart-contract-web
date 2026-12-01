import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "@/i18n";
import { renderWithApp } from "@/test/render";
import { Money } from "./Money";
import { MoneyInput } from "./MoneyInput";

function ControlledMoneyInput({
  initial = "",
  onValue,
  maxVnd,
}: {
  initial?: string;
  onValue?: (val: string) => void;
  maxVnd?: string;
}) {
  const [val, setVal] = useState(initial);
  return (
    <MoneyInput
      value={val}
      maxVnd={maxVnd}
      onChange={(next) => {
        setVal(next);
        onValue?.(next);
      }}
    />
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
});

describe("Money component", () => {
  it("renders compact display with full Vietnamese tooltip and aria-label", async () => {
    renderWithApp(<Money value="1000000000" context="compact" />, {
      user: null,
    });
    const el = screen.getByTestId("money-value");
    expect(el).toHaveTextContent("1 tỷ");
    expect(el).toHaveAttribute("aria-label", "1.000.000.000 ₫");

    await userEvent.setup().hover(el);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "1.000.000.000 ₫",
    );
  });

  it("renders full, million, fallback, and legacy fromMillion values across vi and en", async () => {
    const first = renderWithApp(
      <div>
        <Money value="1250500000" context="full" data-testid="full-money" />
        <Money
          value="1250500000"
          context="million"
          data-testid="million-money"
        />
        <Money
          value="1250.50"
          fromMillion
          context="compact"
          data-testid="legacy-money"
        />
        <Money value={null} data-testid="empty-money" />
      </div>,
      { user: null },
    );

    expect(screen.getByTestId("full-money")).toHaveTextContent(
      "1.250.500.000 ₫",
    );
    expect(screen.getByTestId("million-money")).toHaveTextContent(
      "1.250,5 triệu",
    );
    expect(screen.getByTestId("legacy-money")).toHaveTextContent("1,25 tỷ");
    expect(screen.getByTestId("legacy-money")).toHaveAttribute(
      "aria-label",
      "1.250.500.000 ₫",
    );
    expect(screen.getByTestId("empty-money")).toHaveTextContent("—");

    first.unmount();
    await i18n.changeLanguage("en");
    renderWithApp(<Money value="1000000000" context="compact" />, {
      user: null,
    });
    expect(screen.getByTestId("money-value")).toHaveTextContent("1B ₫");
    expect(screen.getByTestId("money-value")).toHaveAttribute(
      "aria-label",
      "1,000,000,000 ₫",
    );
  });
});

describe("MoneyInput component", () => {
  it("groups typed digits with separator, emits integer string, and displays '= 1 tỷ đồng' hint", async () => {
    const onValue = vi.fn();
    renderWithApp(<ControlledMoneyInput onValue={onValue} />, { user: null });
    const input = screen.getByTestId("money-input");
    const user = userEvent.setup();

    await user.type(input, "1000000000");

    expect(input).toHaveValue("1.000.000.000");
    expect(onValue).toHaveBeenLastCalledWith("1000000000");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent(
      "= 1 tỷ đồng",
    );
  });

  it("handles English locale grouping and equivalent hint", async () => {
    await i18n.changeLanguage("en");
    renderWithApp(<ControlledMoneyInput initial="1000000000" />, {
      user: null,
    });
    expect(screen.getByTestId("money-input")).toHaveValue("1,000,000,000");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent("= 1B ₫");
  });

  it("blocks decimals, negatives, and non-digit typing while clearing resets to empty", async () => {
    const onValue = vi.fn();
    renderWithApp(<ControlledMoneyInput onValue={onValue} />, { user: null });
    const input = screen.getByTestId("money-input");
    const user = userEvent.setup();

    await user.type(input, "-");
    expect(input).toHaveValue("");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent(
      "không âm",
    );

    await user.type(input, "500.25abc");
    expect(input).toHaveValue("50.025");
    expect(onValue).toHaveBeenLastCalledWith("50025");

    await user.clear(input);
    expect(input).toHaveValue("");
    expect(onValue).toHaveBeenLastCalledWith("");
  });

  it("parses grouped pasted integers cleanly and rejects decimal or negative pastes", async () => {
    const onValue = vi.fn();
    renderWithApp(<ControlledMoneyInput onValue={onValue} />, { user: null });
    const input = screen.getByTestId("money-input");
    const user = userEvent.setup();

    await user.click(input);
    await user.paste("1.500.000 ₫");
    expect(input).toHaveValue("1.500.000");
    expect(onValue).toHaveBeenLastCalledWith("1500000");

    await user.paste("100.5");
    expect(input).toHaveValue("1.500.000");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent(
      "thập phân",
    );

    await user.paste("-900");
    expect(input).toHaveValue("1.500.000");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent(
      "không âm",
    );
  });

  it("enforces MAX_CONTRACT_VND on large pasted or typed integers", async () => {
    const onValue = vi.fn();
    renderWithApp(
      <ControlledMoneyInput initial="1000000000000" onValue={onValue} />,
      { user: null },
    );
    const input = screen.getByTestId("money-input");
    expect(input).toHaveValue("1.000.000.000.000");

    const user = userEvent.setup();
    await user.click(input);
    await user.paste("1000000000001");
    expect(input).toHaveValue("1.000.000.000.000");
    expect(screen.getByTestId("money-input-hint")).toHaveTextContent(
      "vượt giới hạn",
    );
  });
});
