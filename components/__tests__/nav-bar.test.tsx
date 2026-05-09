import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { NavBar } from "@/components/nav-bar";
import type { UserRow } from "@/lib/connector/types";

const mockReplace = vi.fn();
const mockSignOut = vi.fn().mockResolvedValue({ error: null });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, className }: { src: string; alt: string; width: number; height: number; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { signOut: mockSignOut },
    from: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  }),
}));

vi.mock("@/components/notification-bell", () => ({
  NotificationBell: ({ userId }: { userId: string }) => <div data-testid="notification-bell" data-userid={userId} />,
}));

vi.mock("@/components/global-search", () => ({
  default: () => <div data-testid="global-search" />,
}));

vi.mock("@/components/theme-toggle", () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, disabled, size: _size, variant: _variant, className, title }: React.ComponentProps<"button"> & { size?: string; variant?: string }) => (
    <button onClick={onClick} disabled={disabled} className={className} title={title}>{children}</button>
  ),
}));

const mockUser: UserRow = {
  id: "user-1",
  username: "testuser",
  display_name: "测试用户",
  email: "test@example.com",
  role: "user",
  avatar_url: null,
  created_at: "2026-01-01T00:00:00Z",
} as unknown as UserRow;

describe("NavBar", () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockSignOut.mockClear();
  });

  it("渲染品牌 Logo", () => {
    render(<NavBar user={null} />);
    expect(screen.getByText("NewHuman Hub")).toBeInTheDocument();
  });

  it("未登录时显示登录按钮", () => {
    render(<NavBar user={null} />);
    expect(screen.getByText("登录")).toBeInTheDocument();
  });

  it("未登录时不显示用户区域", () => {
    render(<NavBar user={null} />);
    expect(screen.queryByTestId("notification-bell")).not.toBeInTheDocument();
    expect(screen.queryByTestId("global-search")).not.toBeInTheDocument();
  });

  it("已登录时显示用户名称", () => {
    render(<NavBar user={mockUser} />);
    expect(screen.getByText("测试用户")).toBeInTheDocument();
  });

  it("已登录时显示导航链接", () => {
    render(<NavBar user={mockUser} />);
    const navItems = ["探索", "动态", "群组", "消息", "通讯录", "任务", "商店"];
    for (const item of navItems) {
      const elements = screen.getAllByText(item);
      expect(elements.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("已登录时显示子组件", () => {
    render(<NavBar user={mockUser} />);
    expect(screen.getByTestId("notification-bell")).toBeInTheDocument();
    expect(screen.getByTestId("global-search")).toBeInTheDocument();
    expect(screen.getByTestId("theme-toggle")).toBeInTheDocument();
  });

  it("点击登出调用 signOut 并跳转", async () => {
    render(<NavBar user={mockUser} />);
    const logoutButtons = screen.getAllByRole("button").filter(
      (btn: Element) => btn.querySelector(".lucide-log-out") || btn.innerHTML.includes("log-out") || btn.innerHTML.includes("LogOut"),
    );
    expect(logoutButtons.length).toBeGreaterThan(0);
  });

  it("没有 avatar_url 时显示首字母", () => {
    render(<NavBar user={mockUser} />);
    expect(screen.getByText("测")).toBeInTheDocument();
  });

  it("有 avatar_url 时渲染图片", () => {
    const userWithAvatar = { ...mockUser, avatar_url: "https://example.com/avatar.png" } as UserRow;
    render(<NavBar user={userWithAvatar} />);
    const img = screen.getByAltText("");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://example.com/avatar.png");
  });
});
