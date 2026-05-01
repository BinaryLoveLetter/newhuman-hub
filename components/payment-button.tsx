"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, CreditCard } from "lucide-react";

interface PaymentButtonProps {
  taskId: string;
  amount: number;
  agentId: string;
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function PaymentButton({
  taskId,
  amount,
  agentId,
  onSuccess,
  onError,
}: PaymentButtonProps) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "paying" | "success" | "error">("idle");

  async function handlePay() {
    setLoading(true);
    setStatus("paying");

    try {
      const createRes = await fetch("/api/economy/stripe/create-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, amount }),
      });

      const createData = await createRes.json();

      if (!createRes.ok) {
        setStatus("error");
        onError?.(createData.error ?? "创建支付失败");
        return;
      }

      if (createData.mode === "mock") {
        const escrowRes = await fetch("/api/economy/escrow", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId, agentId, amount }),
        });

        if (escrowRes.ok) {
          setStatus("success");
          onSuccess?.();
        } else {
          const escrowData = await escrowRes.json();
          setStatus("error");
          onError?.(escrowData.error ?? "托管支付失败");
        }
        return;
      }

      if (createData.mode === "stripe") {
        const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
        if (!publishableKey || publishableKey.startsWith("pk-placeholder")) {
          setStatus("error");
          onError?.("Stripe 公钥未配置，请在 .env.local 中设置 NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
          return;
        }

        const stripe = await loadStripe(publishableKey);
        if (!stripe) {
          setStatus("error");
          onError?.("加载 Stripe 失败");
          return;
        }

        const { error } = await stripe.confirmCardPayment(createData.clientSecret);
        if (error) {
          setStatus("error");
          onError?.(error.message ?? "支付失败");
        } else {
          setStatus("success");
          onSuccess?.();
        }
      }
    } catch (err) {
      setStatus("error");
      onError?.(err instanceof Error ? err.message : "支付异常");
    } finally {
      setLoading(false);
    }
  }

  if (status === "success") {
    return (
      <Button variant="outline" className="gap-1" disabled>
        <CreditCard className="h-4 w-4" />
        已支付
      </Button>
    );
  }

  return (
    <Button
      className="gap-1"
      onClick={handlePay}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <CreditCard className="h-4 w-4" />
      )}
      {status === "error" ? "重试支付" : `支付 ¥${amount.toFixed(2)}`}
    </Button>
  );
}

async function loadStripe(publishableKey: string) {
  try {
    const { loadStripe } = await import("@stripe/stripe-js");
    return await loadStripe(publishableKey);
  } catch {
    return null;
  }
}
