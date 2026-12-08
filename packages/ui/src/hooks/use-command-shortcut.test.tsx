import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { useCommandShortcut } from "./use-command-shortcut";

function Harness({ onTrigger }: { onTrigger: () => void }) {
  useCommandShortcut(onTrigger);
  return <input aria-label="field" />;
}

describe("useCommandShortcut", () => {
  it("fires on Ctrl+K and on / outside a text field, but not on / while typing", async () => {
    const user = userEvent.setup();
    const onTrigger = vi.fn<() => void>();
    const { getByRole } = render(<Harness onTrigger={onTrigger} />);

    await user.keyboard("{Control>}k{/Control}");
    expect(onTrigger).toHaveBeenCalledTimes(1);

    await user.keyboard("/");
    expect(onTrigger).toHaveBeenCalledTimes(2);

    await user.click(getByRole("textbox", { name: "field" }));
    await user.keyboard("/");
    expect(onTrigger).toHaveBeenCalledTimes(2);
  });
});
