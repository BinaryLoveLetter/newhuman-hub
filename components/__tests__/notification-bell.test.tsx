import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NotificationBell } from "@/components/notification-bell";

const mockFetch = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => ({
      on: () => ({
        on: () => ({
          subscribe: vi.fn(),
        }),
      }),
    }),
    removeChannel: vi.fn(),
  }),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, variant: _variant, size: _size, className }: React.ComponentProps<"button"> & { variant?: string; size?: string }) => (
    <button onClick={onClick} className={className}>{children}</button>
  ),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <span className={className}>{children}</span>
  ),
}));

vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr />,
}));

vi.mock("@/lib/security/input-sanitizer", () => ({
  sanitizeUrl: (url: string | null) => url,
}));

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mockFetch;
  });

  it("渲染铃铛图标", () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ unreadCount: 0 }),
    });

    render(<NotificationBell userId="user-1" />);
    expect(document.querySelector(".lucide-bell")).toBeInTheDocument();
  });

  it("有未读时显示 Badge", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ unreadCount: 5 }),
    });

    render(<NotificationBell userId="user-1" />);

    await waitFor(() => {
      expect(screen.getByText("5")).toBeInTheDocument();
    });
  });

  it("超过 99 条未读时显示 99+", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ unreadCount: 150 }),
    });

    render(<NotificationBell userId="user-1" />);

    await waitFor(() => {
      expect(screen.getByText("99+")).toBeInTheDocument();
    });
  });

  it("没有未读时不显示 Badge", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ unreadCount: 0 }),
    });

    render(<NotificationBell userId="user-1" />);

    await waitFor(() => {
      expect(screen.queryByText("0")).not.toBeInTheDocument();
    });
  });

  it("点击铃铛打开下拉面板", async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ unreadCount: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ notifications: [] }),
      });

    render(<NotificationBell userId="user-1" />);

    const bell = document.querySelector(".lucide-bell")?.closest("button")!;
    fireEvent.click(bell);

    await waitFor(() => {
      expect(screen.getByText("通知")).toBeInTheDocument();
      expect(screen.getByText("暂无通知")).toBeInTheDocument();
    });
  });

  it("显示通知列表", async () => {
    const notifications = [
      {
        id: "n1",
        type: "task",
        title: "任务通知",
        body: "你的任务有更新",
        link: null,
        read: false,
        created_at: new Date().toISOString(),
      },
      {
        id: "n2",
        type: "economy",
        title: "付款通知",
        body: "已收到付款",
        link: null,
        read: true,
        created_at: new Date(Date.now() - 60000).toISOString(),
      },
    ];

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ unreadCount: 1 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ notifications }),
      });

    render(<NotificationBell userId="user-1" />);

    const bell = document.querySelector(".lucide-bell")?.closest("button")!;
    fireEvent.click(bell);

    await waitFor(() => {
      expect(screen.getByText("任务通知")).toBeInTheDocument();
      expect(screen.getByText("付款通知")).toBeInTheDocument();
      expect(screen.getByText("全部已读")).toBeInTheDocument();
    });
  });

  it("有未读时显示全部已读按钮", async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ unreadCount: 3 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          notifications: [{
            id: "n1",
            type: "task",
            title: "通知",
            body: "",
            link: null,
            read: false,
            created_at: new Date().toISOString(),
          }],
        }),
      });

    render(<NotificationBell userId="user-1" />);

    const bell = document.querySelector(".lucide-bell")?.closest("button")!;
    fireEvent.click(bell);

    await waitFor(() => {
      expect(screen.getByText("全部已读")).toBeInTheDocument();
    });
  });

  it("点击通知标记已读", async () => {
    const notifications = [{
      id: "n1",
      type: "task",
      title: "新通知",
      body: "详情",
      link: null,
      read: false,
      created_at: new Date().toISOString(),
    }];

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ unreadCount: 1 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ notifications }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({}),
      });

    render(<NotificationBell userId="user-1" />);

    const bell = document.querySelector(".lucide-bell")?.closest("button")!;
    fireEvent.click(bell);

    await waitFor(() => {
      expect(screen.getByText("新通知")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("新通知").closest("div")!);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/notifications",
        expect.objectContaining({
          method: "PATCH",
          body: expect.stringContaining("mark_read"),
        }),
      );
    });
  });
});
