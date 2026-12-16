import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  TableLoading,
  TablePagination,
  DataTable,
  type DataTableColumn,
} from "../../components/ui/table";

describe("Table Primitives", () => {
  it("renders basic table structure with semantic tags", () => {
    render(
      <TableContainer bordered shadow id="test-container">
        <Table density="dense" hoverable striped>
          <TableHeader>
            <TableRow>
              <TableHead align="left">Tên</TableHead>
              <TableHead align="right">Giá</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow selected>
              <TableCell align="left">Sản phẩm A</TableCell>
              <TableCell align="right" noWrap>
                100.000 ₫
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    );

    const container = screen.getByRole("table").parentElement;
    expect(container).toBeDefined();
    expect(screen.getByText("Tên")).toBeDefined();
    expect(screen.getByText("Giá")).toBeDefined();
    expect(screen.getByText("Sản phẩm A")).toBeDefined();
    expect(screen.getByText("100.000 ₫")).toBeDefined();
  });

  it("handles sortable TableHead click", () => {
    const handleSort = vi.fn();
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead sortable sorted="asc" onSort={handleSort}>
              Doanh thu
            </TableHead>
          </TableRow>
        </TableHeader>
      </Table>
    );

    const sortBtn = screen.getByRole("button");
    expect(sortBtn).toBeDefined();
    fireEvent.click(sortBtn);
    expect(handleSort).toHaveBeenCalledTimes(1);
  });

  it("renders TableEmpty state with icon, title and description", () => {
    render(
      <Table>
        <TableBody>
          <TableEmpty
            colSpan={4}
            title="Trống"
            description="Không tìm thấy bản ghi"
            action={<button>Thêm mới</button>}
          />
        </TableBody>
      </Table>
    );

    expect(screen.getByText("Trống")).toBeDefined();
    expect(screen.getByText("Không tìm thấy bản ghi")).toBeDefined();
    expect(screen.getByRole("button", { name: "Thêm mới" })).toBeDefined();
  });

  it("renders TableLoading skeleton rows", () => {
    const { container } = render(
      <Table>
        <TableBody>
          <TableLoading colSpan={3} rows={5} />
        </TableBody>
      </Table>
    );

    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(5);
  });

  it("renders TablePagination and handles page changes", () => {
    const handlePageChange = vi.fn();
    const handleSizeChange = vi.fn();

    render(
      <TablePagination
        page={0}
        pageSize={10}
        total={45}
        onPageChange={handlePageChange}
        onPageSizeChange={handleSizeChange}
      />
    );

    expect(screen.getByText(/Hiển thị/)).toBeDefined();
    expect(screen.getByText(/1 - 10/)).toBeDefined();
    expect(screen.getByText(/45/)).toBeDefined();

    const nextBtn = screen.getByLabelText("Trang sau");
    fireEvent.click(nextBtn);
    expect(handlePageChange).toHaveBeenCalledWith(1);
  });
});

describe("DataTable High-Level Component", () => {
  interface TestItem {
    id: string;
    name: string;
    role: string;
    active: boolean;
  }

  const columns: DataTableColumn<TestItem>[] = [
    { key: "id", header: "ID", width: 80 },
    { key: "name", header: "Họ và tên", sortable: true },
    { key: "role", header: "Vai trò" },
    {
      key: "status",
      header: "Trạng thái",
      accessor: item => (item.active ? "Đang hoạt động" : "Tạm ngưng"),
    },
  ];

  const data: TestItem[] = [
    { id: "1", name: "Bảo", role: "Quản trị viên", active: true },
    { id: "2", name: "An", role: "Biên tập viên", active: false },
  ];

  it("renders tabular data with custom cell accessor", () => {
    render(<DataTable columns={columns} data={data} />);

    expect(screen.getByText("Họ và tên")).toBeDefined();
    expect(screen.getByText("Bảo")).toBeDefined();
    expect(screen.getByText("An")).toBeDefined();
    expect(screen.getByText("Đang hoạt động")).toBeDefined();
    expect(screen.getByText("Tạm ngưng")).toBeDefined();
  });

  it("sorts data when clicking sortable header", () => {
    render(<DataTable columns={columns} data={data} />);

    // Initial order: Bảo then An
    const initialCells = screen.getAllByRole("cell");
    const initialNames = initialCells.map(c => c.textContent).filter(t => t === "Bảo" || t === "An");
    expect(initialNames[0]).toBe("Bảo");

    // Click sort button (ascending sort: An then Bảo)
    const sortBtn = screen.getByRole("button", { name: "Họ và tên" });
    fireEvent.click(sortBtn);

    const sortedCells = screen.getAllByRole("cell");
    const sortedNames = sortedCells.map(c => c.textContent).filter(t => t === "Bảo" || t === "An");
    expect(sortedNames[0]).toBe("An");
  });

  it("renders empty state when data is empty", () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        emptyTitle="Không có thành viên"
        emptyDescription="Danh sách thành viên đang trống."
      />
    );

    expect(screen.getByText("Không có thành viên")).toBeDefined();
    expect(screen.getByText("Danh sách thành viên đang trống.")).toBeDefined();
  });

  it("triggers onRowClick when row is clicked", () => {
    const handleRowClick = vi.fn();
    render(<DataTable columns={columns} data={data} onRowClick={handleRowClick} />);

    fireEvent.click(screen.getByText("Bảo"));
    expect(handleRowClick).toHaveBeenCalledWith(data[0], 0);
  });
});
