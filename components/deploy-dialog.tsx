"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Rocket, Loader2 } from "lucide-react";

interface DeployDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentName: string;
  onDeploy: (groupId: string) => Promise<{ success: boolean; error?: string }>;
}

export function DeployDialog({ open, onOpenChange, agentName, onDeploy }: DeployDialogProps) {
  const [groupId, setGroupId] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDeploy() {
    if (!groupId.trim()) {
      setError("请输入群组 ID");
      return;
    }

    setDeploying(true);
    setError(null);

    try {
      const result = await onDeploy(groupId.trim());
      if (result.success) {
        setGroupId("");
        onOpenChange(false);
      } else {
        setError(result.error || "部署失败");
      }
    } catch {
      setError("部署请求失败");
    } finally {
      setDeploying(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Rocket className="h-5 w-5" />
            部署 Agent
          </DialogTitle>
          <DialogDescription>
            将「{agentName}」部署到指定群组
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="group-id">群组 ID</Label>
            <Input
              id="group-id"
              placeholder="请输入目标群组的 ID"
              value={groupId}
              onChange={(e) => {
                setGroupId(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !deploying) handleDeploy();
              }}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deploying}
          >
            取消
          </Button>
          <Button onClick={handleDeploy} disabled={deploying || !groupId.trim()}>
            {deploying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                部署中...
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4" />
                部署
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
