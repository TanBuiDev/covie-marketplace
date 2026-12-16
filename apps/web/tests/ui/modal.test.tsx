import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/ui/modal";

afterEach(cleanup);

describe("UI Primitive: Modal component", () => {
  it("does not render into document when isOpen is false", () => {
    render(
      <Modal isOpen={false} onClose={vi.fn()} title="Tiêu đề thử nghiệm">
        <p>Nội dung ẩn</p>
      </Modal>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders into document body with title, subtitle, content, and footer when isOpen is true", () => {
    const handleClose = vi.fn();
    render(
      <Modal
        isOpen={true}
        onClose={handleClose}
        title="Cập nhật khu vực"
        subtitle="Chọn khu vực áp dụng chính sách mới"
        footer={<button type="button">Lưu thay đổi</button>}
      >
        <p>Nội dung form bên trong</p>
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Cập nhật khu vực")).toBeInTheDocument();
    expect(screen.getByText("Chọn khu vực áp dụng chính sách mới")).toBeInTheDocument();
    expect(screen.getByText("Nội dung form bên trong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: "Đóng" });
    expect(closeBtn).toBeInTheDocument();
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("closes when clicking on backdrop if closeOnBackdropClick is true", () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose} closeOnBackdropClick={true}>
        <div>Nội dung</div>
      </Modal>
    );

    const backdrop = screen.getByTestId("modal-backdrop");
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when clicking inside the modal dialog", () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose} closeOnBackdropClick={true}>
        <button type="button">Bên trong</button>
      </Modal>
    );

    const innerBtn = screen.getByRole("button", { name: "Bên trong" });
    fireEvent.click(innerBtn);
    expect(handleClose).not.toHaveBeenCalled();
  });

  it("closes on Escape key press by default", () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose}>
        <div>Nội dung modal</div>
      </Modal>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("does not close on Escape key if closeOnEsc is false", () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose} closeOnEsc={false}>
        <div>Nội dung modal</div>
      </Modal>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(handleClose).not.toHaveBeenCalled();
  });

  it("applies correct size classes", () => {
    const { rerender } = render(
      <Modal isOpen={true} onClose={vi.fn()} size="sm">
        <div>Size SM</div>
      </Modal>
    );
    expect(screen.getByTestId("modal-dialog").className).toContain("sizeSm");

    rerender(
      <Modal isOpen={true} onClose={vi.fn()} size="lg">
        <div>Size LG</div>
      </Modal>
    );
    expect(screen.getByTestId("modal-dialog").className).toContain("sizeLg");

    rerender(
      <Modal isOpen={true} onClose={vi.fn()} size="full">
        <div>Size Full</div>
      </Modal>
    );
    expect(screen.getByTestId("modal-dialog").className).toContain("sizeFull");
  });

  it("locks and restores document.body overflow when opening and closing", () => {
    const initialOverflow = document.body.style.overflow;
    const { rerender } = render(
      <Modal isOpen={true} onClose={vi.fn()}>
        <div>Modal khóa scroll</div>
      </Modal>
    );

    expect(document.body.style.overflow).toBe("hidden");

    rerender(
      <Modal isOpen={false} onClose={vi.fn()}>
        <div>Modal đã đóng</div>
      </Modal>
    );

    expect(document.body.style.overflow).toBe(initialOverflow);
  });

  it("renders subcomponents ModalHeader, ModalBody, ModalFooter correctly", () => {
    render(
      <div>
        <ModalHeader>Header tùy biến</ModalHeader>
        <ModalBody>Body tùy biến</ModalBody>
        <ModalFooter>Footer tùy biến</ModalFooter>
      </div>
    );

    expect(screen.getByText("Header tùy biến")).toBeInTheDocument();
    expect(screen.getByText("Body tùy biến")).toBeInTheDocument();
    expect(screen.getByText("Footer tùy biến")).toBeInTheDocument();
  });
});
