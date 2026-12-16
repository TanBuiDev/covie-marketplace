import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileDropzone } from "@/components/ui/file-dropzone";

afterEach(cleanup);

describe("UI Primitive: FileDropzone component", () => {
  it("renders dropzone with title and hidden input", () => {
    render(<FileDropzone onFilesSelected={vi.fn()} />);

    expect(screen.getByTestId("file-dropzone")).toBeInTheDocument();
    expect(screen.getByText(/Kéo thả tệp vào đây/)).toBeInTheDocument();

    const input = screen.getByTestId("file-dropzone-input");
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("type", "file");
  });

  it("handles valid file selection via input change", () => {
    const handleFiles = vi.fn();
    render(<FileDropzone onFilesSelected={handleFiles} />);

    const input = screen.getByTestId("file-dropzone-input");
    const file = new File(["test content"], "photo.jpg", { type: "image/jpeg" });

    fireEvent.change(input, { target: { files: [file] } });

    expect(handleFiles).toHaveBeenCalledWith([file]);
  });

  it("shows error when uploading more than 1 file if multiple is false", () => {
    const handleFiles = vi.fn();
    render(<FileDropzone onFilesSelected={handleFiles} multiple={false} />);

    const input = screen.getByTestId("file-dropzone-input");
    const file1 = new File(["1"], "a.jpg", { type: "image/jpeg" });
    const file2 = new File(["2"], "b.jpg", { type: "image/jpeg" });

    fireEvent.change(input, { target: { files: [file1, file2] } });

    expect(screen.getByRole("alert")).toHaveTextContent("Chỉ được tải lên 1 tệp duy nhất.");
    expect(handleFiles).not.toHaveBeenCalled();
  });

  it("shows error when file exceeds maxSizeMb", () => {
    const handleFiles = vi.fn();
    render(<FileDropzone onFilesSelected={handleFiles} maxSizeMb={1} />);

    const input = screen.getByTestId("file-dropzone-input");
    // 2MB file
    const largeFile = new File([new ArrayBuffer(2 * 1024 * 1024)], "heavy.png", {
      type: "image/png",
    });

    fireEvent.change(input, { target: { files: [largeFile] } });

    expect(screen.getByRole("alert")).toHaveTextContent('Tệp "heavy.png" vượt quá dung lượng 1MB.');
    expect(handleFiles).not.toHaveBeenCalled();
  });

  it("handles drag over and drop events", () => {
    const handleFiles = vi.fn();
    render(<FileDropzone onFilesSelected={handleFiles} />);

    const dropzone = screen.getByTestId("file-dropzone");
    const file = new File(["sample"], "avatar.png", { type: "image/png" });

    fireEvent.dragOver(dropzone);
    expect(dropzone.className).toContain("dragOver");

    fireEvent.dragLeave(dropzone);
    expect(dropzone.className).not.toContain("dragOver");

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [file] },
    });

    expect(handleFiles).toHaveBeenCalledWith([file]);
  });

  it("renders previews and calls onRemovePreview", () => {
    const handleRemove = vi.fn();
    render(
      <FileDropzone
        onFilesSelected={vi.fn()}
        previewUrls={["https://example.com/p1.jpg", "https://example.com/p2.jpg"]}
        onRemovePreview={handleRemove}
      />
    );

    const previews = screen.getByTestId("dropzone-previews");
    expect(previews.children).toHaveLength(2);

    const removeBtn = screen.getByRole("button", { name: "Xóa ảnh 1" });
    fireEvent.click(removeBtn);
    expect(handleRemove).toHaveBeenCalledWith(0);
  });
});
