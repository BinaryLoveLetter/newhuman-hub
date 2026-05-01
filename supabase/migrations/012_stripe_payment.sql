-- ============================================================
-- Phase 6B: Stripe 支付集成 —— transactions 表新增 stripe_payment_intent_id 列
-- 用于关联 Stripe PaymentIntent，支持真实支付流程
-- ============================================================

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;

CREATE INDEX IF NOT EXISTS idx_transactions_stripe_payment_intent_id
  ON public.transactions(stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;
