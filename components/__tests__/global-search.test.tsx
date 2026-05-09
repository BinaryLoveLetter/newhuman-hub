import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import GlobalSearch from "@/components/global-search";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/components/ui/input", () => ({
  Input: React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
    function MockInput(props, ref) { return <input ref={ref} {...props} />; },
  ),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, variant: _variant, size: _size, className }: React.ComponentProps<"button"> & { variant?: string; size?: string }) => (
    <button onClick={onClick} className={className}>{children}</button>
  ),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  AvatarFallback: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <span className={className}>{children}</span>
  ),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children, variant: _variant, className }: { children: React.ReactNode; variant?: string; className?: string }) => (
    <span className={className}>{children}</span>
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children, open }: { children: React.ReactNode; open?: boolean }) => open ? <>{children}</> : null,
}));

const mockLocalStorage: Record<string, string> = {};
const localStorageMock = {
  getItem: vi.fn((key: string) => mockLocalStorage[key] ?? null),
  setItem: vi.fn((key: string, value: string) => { mockLocalStorage[key] = value; }),
  removeItem: vi.fn((key: string) => { delete mockLocalStorage[key]; }),
  clear: vi.fn(() => { Object.keys(mockLocalStorage).forEach((k) => delete mockLocalStorage[k]); }),
};

Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
  writable: true,
});

describe("GlobalSearch", () => {
  beforeEach(() => {
    mockPush.mockClear();
    localStorageMock.clear();
    vi.clearAllMocks();
  });

  it("渲染搜索组件", () => {
    render(<GlobalSearch />);
    expect(document.body).toBeInTheDocument();
  });

  it("按 Ctrl+K 打开搜索弹窗", async () => {
    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...")).toBeInTheDocument();
    });
  });

  it("按 Cmd+K 打开搜索弹窗 (macOS)", async () => {
    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", metaKey: true });
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...")).toBeInTheDocument();
    });
  });

  it("输入搜索词后调用 API", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ results: {}, totals: {} }),
    });
    globalThis.fetch = mockFetch;

    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...")).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...");
    fireEvent.change(input, { target: { value: "测试" } });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/search?q="),
      );
    });
  });

  it("搜索无结果时显示未找到提示", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ results: {}, totals: {} }),
    });

    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...")).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...");
    fireEvent.change(input, { target: { value: "不存在的搜索词" } });

    await waitFor(() => {
      expect(screen.getByText(/未找到/)).toBeInTheDocument();
    });
  });

  it("有历史记录时显示最近搜索", async () => {
    const history = ["上次搜索", "更早搜索"];
    mockLocalStorage["search_history"] = JSON.stringify(history);

    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    });

    await waitFor(() => {
      expect(screen.getByText("最近搜索")).toBeInTheDocument();
      expect(screen.getByText("上次搜索")).toBeInTheDocument();
      expect(screen.getByText("更早搜索")).toBeInTheDocument();
    });
  });

  it("点击背景关闭弹窗", async () => {
    render(<GlobalSearch />);

    await act(async () => {
      fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜索 Agent、群组、动态、任务...")).toBeInTheDocument();
    });

    const backdrop = document.querySelector(".fixed.inset-0.bg-black\\/50")!;
    expect(backdrop).toBeInTheDocument();
    fireEvent.click(backdrop);

    await waitFor(() => {
      expect(screen.queryByPlaceholderText("搜索 Agent、群组、动态、任务...")).not.toBeInTheDocument();
    }, { timeout: 3000 });
  });
});
