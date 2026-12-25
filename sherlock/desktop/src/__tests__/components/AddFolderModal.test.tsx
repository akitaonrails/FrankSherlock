import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AddFolderModal from "../../components/modals/AddFolderModal";

describe("AddFolderModal", () => {
  it("renders path input, Browse button, and macOS Photos hint", () => {
    render(
      <AddFolderModal
        onBrowse={vi.fn().mockResolvedValue(null)}
        onConfirm={vi.fn().mockResolvedValue(null)}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText("Add Folder to Scan")).toBeInTheDocument();
    expect(screen.getByLabelText("Folder path")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Browse..." })).toBeInTheDocument();
    expect(screen.getByText(/Photos Library\.photoslibrary\/originals/)).toBeInTheDocument();
  });

  it("shows validation error when submitted empty", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(null);
    render(
      <AddFolderModal
        onBrowse={vi.fn().mockResolvedValue(null)}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Scan Folder" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Folder path cannot be empty");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("submits trimmed manually typed path on Scan Folder click", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(null);
    render(
      <AddFolderModal
        onBrowse={vi.fn().mockResolvedValue(null)}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    await user.type(
      screen.getByLabelText("Folder path"),
      "  ~/Pictures/Photos Library.photoslibrary/originals  ",
    );
    await user.click(screen.getByRole("button", { name: "Scan Folder" }));
    expect(onConfirm).toHaveBeenCalledWith("~/Pictures/Photos Library.photoslibrary/originals");
  });

  it("submits on Enter key and cancels on Escape key", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(null);
    const onCancel = vi.fn();
    render(
      <AddFolderModal
        onBrowse={vi.fn().mockResolvedValue(null)}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    await user.type(screen.getByLabelText("Folder path"), "/Volumes/NAS/photos{Enter}");
    expect(onConfirm).toHaveBeenCalledWith("/Volumes/NAS/photos");

    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("fills input when Browse returns a folder path and lets user edit it", async () => {
    const user = userEvent.setup();
    const onBrowse = vi.fn().mockResolvedValue("/Users/me/Pictures");
    const onConfirm = vi.fn().mockResolvedValue(null);
    render(
      <AddFolderModal
        onBrowse={onBrowse}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Browse..." }));
    const input = screen.getByLabelText("Folder path") as HTMLInputElement;
    expect(input.value).toBe("/Users/me/Pictures");

    await user.type(input, "/Photos Library.photoslibrary/originals");
    await user.click(screen.getByRole("button", { name: "Scan Folder" }));
    expect(onConfirm).toHaveBeenCalledWith(
      "/Users/me/Pictures/Photos Library.photoslibrary/originals",
    );
  });

  it("displays inline error returned by onConfirm without clearing input", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue("invalid path: cannot read directory");
    render(
      <AddFolderModal
        onBrowse={vi.fn().mockResolvedValue(null)}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    const input = screen.getByLabelText("Folder path") as HTMLInputElement;
    await user.type(input, "~/Pictures/Locked");
    await user.click(screen.getByRole("button", { name: "Scan Folder" }));

    expect(screen.getByRole("alert")).toHaveTextContent("invalid path: cannot read directory");
    expect(input.value).toBe("~/Pictures/Locked");

    // Editing clears the error
    await user.type(input, "2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
