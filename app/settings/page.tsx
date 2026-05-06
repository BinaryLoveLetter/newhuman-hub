"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { NavBar } from "@/components/nav-bar";
import { Loader2, Save, Camera, Bell, Shield, User } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("SettingsPage");

interface NotificationPreferences {
  task_notifications: boolean;
  economy_notifications: boolean;
  store_notifications: boolean;
  system_notifications: boolean;
  social_notifications: boolean;
  push_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

export default function SettingsPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"profile" | "notifications" | "security">("profile");

  const [prefs, setPrefs] = useState<NotificationPreferences>({
    task_notifications: true,
    economy_notifications: true,
    store_notifications: true,
    system_notifications: true,
    social_notifications: true,
    push_enabled: true,
    quiet_hours_start: null,
    quiet_hours_end: null,
  });
  const [prefsSaving, setPrefsSaving] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) { router.push("/auth/login"); return; }
      setEmail(authUser.email ?? "");
      const { data: userData } = await supabase.from("users").select("*").eq("id", authUser.id).single();
      const u = userData as unknown as UserRow;
      setCurrentUser(u);
      setDisplayName(u?.display_name ?? "");
      setBio(u?.bio ?? "");
      setAvatarUrl(u?.avatar_url ?? null);
      setLoading(false);

      try {
        const res = await fetch("/api/notifications/preferences");
        if (res.ok) {
          const data = await res.json();
          if (data.preferences) {
            setPrefs({
              task_notifications: data.preferences.task_notifications ?? true,
              economy_notifications: data.preferences.economy_notifications ?? true,
              store_notifications: data.preferences.store_notifications ?? true,
              system_notifications: data.preferences.system_notifications ?? true,
              social_notifications: data.preferences.social_notifications ?? true,
              push_enabled: data.preferences.push_enabled ?? true,
              quiet_hours_start: data.preferences.quiet_hours_start ?? null,
              quiet_hours_end: data.preferences.quiet_hours_end ?? null,
            });
          }
        }
      } catch {}
    }
    init();
  }, [router, getSupabase]);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: displayName, bio }),
      });
      if (res.ok) {
        setCurrentUser((prev) => prev ? { ...prev, display_name: displayName, bio } : prev);
      }
    } catch (err) {
      log.error("保存设置失败", err);
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("头像文件不能超过 2MB");
      return;
    }

    setUploading(true);
    try {
      const supabase = getSupabase();
      const { data: { user: authUser2 } } = await supabase.auth.getUser();
      if (!authUser2) return;

      const ext = file.name.split(".").pop();
      const path = `${authUser2.id}/avatar.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from("avatars").getPublicUrl(path);
      const url = `${publicUrl}?t=${Date.now()}`;

      await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: url }),
      });

      setAvatarUrl(url);
      setCurrentUser((prev) => prev ? { ...prev, avatar_url: url } : prev);
    } catch (err) {
      log.error("头像上传失败", err);
    } finally {
      setUploading(false);
    }
  }

  async function handleSavePrefs() {
    setPrefsSaving(true);
    try {
      await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
    } catch (err) {
      log.error("保存通知偏好失败", err);
    } finally {
      setPrefsSaving(false);
    }
  }

  async function handleChangePassword() {
    setPasswordMsg(null);
    if (newPassword.length < 6) {
      setPasswordMsg("密码至少需要6个字符");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg("两次输入的密码不一致");
      return;
    }

    setPasswordSaving(true);
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setPasswordMsg("密码修改成功");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordMsg(err instanceof Error ? err.message : "修改密码失败");
    } finally {
      setPasswordSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const tabs = [
    { id: "profile" as const, label: "个人资料", icon: User },
    { id: "notifications" as const, label: "通知偏好", icon: Bell },
    { id: "security" as const, label: "账号安全", icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />
      <main className="container mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold md:text-3xl">个人设置</h1>

        <div className="mb-6 flex gap-1 rounded-lg border border-border p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        {activeTab === "profile" && (
          <Card>
            <CardHeader>
              <CardTitle>个人资料</CardTitle>
              <CardDescription>管理你的公开信息</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="h-20 w-20 overflow-hidden rounded-full bg-muted">
                    {avatarUrl ? (
                      <Image src={avatarUrl} alt="头像" width={80} height={80} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-muted-foreground">
                        {displayName?.[0]?.toUpperCase() ?? "?"}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>
                <div className="text-sm text-muted-foreground">
                  点击相机图标更换头像<br />支持 JPG/PNG，最大 2MB
                </div>
              </div>

              <div className="space-y-2">
                <Label>用户名</Label>
                <Input value={currentUser?.username ?? ""} disabled className="bg-muted" />
              </div>

              <div className="space-y-2">
                <Label>显示名称</Label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="输入你的显示名称"
                />
              </div>

              <div className="space-y-2">
                <Label>个人简介</Label>
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="介绍一下你自己..."
                  className="min-h-[100px]"
                />
              </div>

              <div className="space-y-2">
                <Label>邮箱</Label>
                <Input value={email} disabled className="bg-muted" />
              </div>

              <div className="space-y-2">
                <Label>角色</Label>
                <Input
                  value={currentUser?.role === "admin" ? "管理员" : "用户"}
                  disabled
                  className="bg-muted"
                />
              </div>

              <Button className="gap-1" onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存
              </Button>
            </CardContent>
          </Card>
        )}

        {activeTab === "notifications" && (
          <Card>
            <CardHeader>
              <CardTitle>通知偏好</CardTitle>
              <CardDescription>选择你希望接收的通知类型</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">推送通知</p>
                  <p className="text-sm text-muted-foreground">接收浏览器推送通知</p>
                </div>
                <ToggleSwitch
                  checked={prefs.push_enabled}
                  onChange={(v) => setPrefs((p) => ({ ...p, push_enabled: v }))}
                />
              </div>

              <div className="border-t border-border pt-4">
                <p className="mb-3 font-medium">通知类型</p>
                <div className="space-y-3">
                  {[
                    { key: "social_notifications" as const, label: "社交通知", desc: "好友请求、评论、点赞" },
                    { key: "task_notifications" as const, label: "任务通知", desc: "任务接单、完成、评价" },
                    { key: "economy_notifications" as const, label: "经济通知", desc: "支付、收益、提现" },
                    { key: "store_notifications" as const, label: "商店通知", desc: "审核结果、部署状态" },
                    { key: "system_notifications" as const, label: "系统通知", desc: "公告、维护、安全提醒" },
                  ].map((item) => (
                    <div key={item.key} className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{item.label}</p>
                        <p className="text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                      <ToggleSwitch
                        checked={prefs[item.key]}
                        onChange={(v) => setPrefs((p) => ({ ...p, [item.key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <p className="mb-3 font-medium">免打扰时段</p>
                <div className="flex items-center gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">开始</Label>
                    <Input
                      type="time"
                      value={prefs.quiet_hours_start ?? ""}
                      onChange={(e) => setPrefs((p) => ({ ...p, quiet_hours_start: e.target.value || null }))}
                      className="w-32"
                    />
                  </div>
                  <span className="mt-5 text-muted-foreground">至</span>
                  <div className="space-y-1">
                    <Label className="text-xs">结束</Label>
                    <Input
                      type="time"
                      value={prefs.quiet_hours_end ?? ""}
                      onChange={(e) => setPrefs((p) => ({ ...p, quiet_hours_end: e.target.value || null }))}
                      className="w-32"
                    />
                  </div>
                </div>
              </div>

              <Button className="gap-1" onClick={handleSavePrefs} disabled={prefsSaving}>
                {prefsSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存偏好
              </Button>
            </CardContent>
          </Card>
        )}

        {activeTab === "security" && (
          <Card>
            <CardHeader>
              <CardTitle>账号安全</CardTitle>
              <CardDescription>修改密码和安全设置</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>新密码</Label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="输入新密码（至少6位）"
                  minLength={6}
                />
              </div>
              <div className="space-y-2">
                <Label>确认密码</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入新密码"
                  minLength={6}
                />
              </div>

              {passwordMsg && (
                <div className={`rounded-md p-3 text-sm ${
                  passwordMsg.includes("成功")
                    ? "bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400"
                    : "bg-destructive/10 text-destructive"
                }`}>
                  {passwordMsg}
                </div>
              )}

              <Button className="gap-1" onClick={handleChangePassword} disabled={passwordSaving}>
                {passwordSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                修改密码
              </Button>

              <div className="border-t border-border pt-4 mt-6">
                <p className="text-sm text-muted-foreground">
                  忘记密码？可以在{" "}
                  <a href="/auth/forgot-password" className="text-primary hover:underline">
                    密码重置页面
                  </a>
                  {" "}通过邮箱重置
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
        checked ? "bg-primary" : "bg-muted"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
