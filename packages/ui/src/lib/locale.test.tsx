import { CalendarDate } from "@internationalized/date";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Calendar } from "../components/calendar";
import { Dialog } from "../components/dialog";
import { ENGLISH_UI_LABELS, LocaleProvider } from "./locale";

describe("LocaleProvider", () => {
  it("sets the calendar's language from the app, not the browser", () => {
    render(
      <LocaleProvider locale="da-DK">
        <Calendar defaultFocusedValue={new CalendarDate(1901, 3, 12)} />
      </LocaleProvider>,
    );
    expect(screen.getByRole("heading").textContent).toMatch(/marts 1901/i);
  });

  it("switches with the locale it's given", () => {
    render(
      <LocaleProvider locale="en-GB">
        <Calendar defaultFocusedValue={new CalendarDate(1901, 3, 12)} />
      </LocaleProvider>,
    );
    expect(screen.getByRole("heading").textContent).toMatch(/March 1901/);
  });

  it("hands its labels to the package's own text, English without one", () => {
    const { unmount } = render(
      <Dialog title="Person" open>
        body
      </Dialog>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    unmount();

    render(
      <LocaleProvider locale="da-DK" labels={{ ...ENGLISH_UI_LABELS, close: "Luk" }}>
        <Dialog title="Person" open>
          body
        </Dialog>
      </LocaleProvider>,
    );
    expect(screen.getByRole("button", { name: "Luk" })).toBeTruthy();
  });
});
