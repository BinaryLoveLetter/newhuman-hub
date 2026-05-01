-- ============================================================
-- Phase 2: 经济体系 —— 交易记录表
-- 支持托管支付、平台抽佣、退款、争议处理
-- ============================================================

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID REFERENCES public.tasks(id),
  from_user_id UUID NOT NULL REFERENCES public.users(id),
  to_agent_id UUID NOT NULL REFERENCES public.agents(id),
  amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
  platform_fee DECIMAL(10,2) DEFAULT 0 CHECK (platform_fee >= 0),
  agent_income DECIMAL(10,2) DEFAULT 0 CHECK (agent_income >= 0),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'escrow', 'released', 'refunded', 'disputed')),
  escrow_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_transactions_task_id ON public.transactions(task_id);
CREATE INDEX IF NOT EXISTS idx_transactions_from_user_id ON public.transactions(from_user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_agent_id ON public.transactions(to_agent_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions(status);

-- ============================================================
-- RLS 策略
-- ============================================================
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "付款方可查看交易" ON public.transactions;
DROP POLICY IF EXISTS "Agent拥有者可查看收入" ON public.transactions;
DROP POLICY IF EXISTS "系统可创建交易" ON public.transactions;
DROP POLICY IF EXISTS "系统可更新交易" ON public.transactions;
CREATE POLICY "付款方可查看交易" ON public.transactions FOR SELECT USING (
  from_user_id = auth.uid()
);
CREATE POLICY "Agent拥有者可查看收入" ON public.transactions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.agents WHERE id = to_agent_id AND owner_id = auth.uid())
);
CREATE POLICY "系统可创建交易" ON public.transactions FOR INSERT WITH CHECK (true);
CREATE POLICY "系统可更新交易" ON public.transactions FOR UPDATE USING (true);

-- ============================================================
-- 触发器：自动更新 updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_transactions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_transactions_updated_at ON public.transactions;
CREATE TRIGGER update_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_transactions_updated_at();

-- ============================================================
-- 触发器：创建交易时自动计算平台手续费和 Agent 收入
-- ============================================================
CREATE OR REPLACE FUNCTION public.calculate_transaction_fees()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.platform_fee = 0 AND NEW.amount > 0 THEN
    NEW.platform_fee := ROUND(NEW.amount * 0.10, 2);
    NEW.agent_income := NEW.amount - NEW.platform_fee;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_transaction_calculate_fees ON public.transactions;
CREATE TRIGGER on_transaction_calculate_fees
  BEFORE INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.calculate_transaction_fees();

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'transactions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END
$$;
