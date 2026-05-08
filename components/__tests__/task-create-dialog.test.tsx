import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TaskCreateDialog, type NewTaskForm } from "@/components/task-create-dialog";

const defaultForm: NewTaskForm = {
  title: "",
  description: "",
  budget: 0,
  category: "general",
  priority: "normal",
  deadline: "",
};

function renderDialog(overrides: Partial<{
  open: boolean;
  form: NewTaskForm;
  creating: boolean;
  error: string | null;
}>) {
  const handleOpenChange = vi.fn();
  const handleFormChange = vi.fn();
  const handleCreate = vi.fn();

  const { rerender, unmount } = render(
    <TaskCreateDialog
      open={overrides.open ?? false}
      onOpenChange={handleOpenChange}
      form={overrides.form ?? defaultForm}
      onFormChange={handleFormChange}
      creating={overrides.creating ?? false}
      error={overrides.error ?? null}
      onCreate={handleCreate}
    />,
  );

  return { handleOpenChange, handleFormChange, handleCreate, rerender, unmount };
}

describe("TaskCreateDialog", () => {
  it("渲染发布任务按钮", () => {
    renderDialog({});
    expect(screen.getByText("发布任务")).toBeInTheDocument();
  });

  it("点击按钮后打开弹窗并显示表单", () => {
    renderDialog({ open: true });
    expect(screen.getByText("发布新任务")).toBeInTheDocument();
    expect(screen.getByText("任务标题")).toBeInTheDocument();
    expect(screen.getByText("任务描述")).toBeInTheDocument();
    expect(screen.getByText("预算（元）")).toBeInTheDocument();
    expect(screen.getByText("分类")).toBeInTheDocument();
    expect(screen.getByText("优先级")).toBeInTheDocument();
    expect(screen.getByText("截止日期（可选）")).toBeInTheDocument();
  });

  it("表单输入时触发 onFormChange", () => {
    const { handleFormChange } = renderDialog({ open: true });

    const titleInput = screen.getByPlaceholderText("例如：帮我写一篇技术博客");
    fireEvent.change(titleInput, { target: { value: "新任务" } });

    expect(handleFormChange).toHaveBeenCalledWith(
      expect.objectContaining({ title: "新任务" }),
    );
  });

  it("标题为空时创建按钮 disabled", () => {
    renderDialog({ open: true, form: { ...defaultForm, title: "" } });
    const buttons = screen.getAllByText("发布任务");
    const createBtn = buttons[buttons.length - 1];
    expect(createBtn).toBeDisabled();
  });

  it("有标题时创建按钮可用", () => {
    renderDialog({ open: true, form: { ...defaultForm, title: "有效的任务" } });
    const buttons = screen.getAllByText("发布任务");
    const createBtn = buttons[buttons.length - 1];
    expect(createBtn).not.toBeDisabled();
  });

  it("点击创建按钮调用 onCreate", () => {
    const { handleCreate } = renderDialog({
      open: true,
      form: { ...defaultForm, title: "测试任务" },
    });

    const buttons = screen.getAllByText("发布任务");
    const createBtn = buttons[buttons.length - 1];
    fireEvent.click(createBtn);
    expect(handleCreate).toHaveBeenCalledTimes(1);
  });

  it("创建中时显示发布中且按钮 disabled", () => {
    renderDialog({
      open: true,
      form: { ...defaultForm, title: "测试" },
      creating: true,
    });

    const createBtn = screen.getByText("发布中...");
    expect(createBtn).toBeDisabled();
  });

  it("有错误时显示错误信息", () => {
    renderDialog({ open: true, error: "预算不能为空" });
    expect(screen.getByText("预算不能为空")).toBeInTheDocument();
  });

  it("预算输入触发 onFormChange 并转换数字", () => {
    const { handleFormChange } = renderDialog({ open: true });

    const budgetInput = screen.getByDisplayValue("0");
    fireEvent.change(budgetInput, { target: { value: "100" } });

    expect(handleFormChange).toHaveBeenCalledWith(
      expect.objectContaining({ budget: 100 }),
    );
  });
});