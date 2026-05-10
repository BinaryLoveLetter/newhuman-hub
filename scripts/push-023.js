const fs = require('fs');
const path = require('path');

const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || process.env.SUPABASE_REF;

if (!SUPABASE_ACCESS_TOKEN) {
  console.error('Please set SUPABASE_ACCESS_TOKEN');
  process.exit(1);
}

if (!PROJECT_REF) {
  console.error('Please set SUPABASE_PROJECT_REF');
  process.exit(1);
}

const URL = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

async function execSql(sql) {
  const preview = sql.substring(0, 120).replace(/\n/g, ' ');
  console.log(`Executing: ${preview}...`);
  try {
    const res = await fetch(URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: sql }),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error(`  ERROR: ${JSON.stringify(data).substring(0, 300)}`);
    } else {
      console.log(`  OK`);
    }
  } catch (err) {
    console.error(`  FETCH ERROR: ${err.message}`);
  }
}

async function main() {
  // 1. Fix create_task_chat_group function (was broken in 022)
  await execSql(`
    CREATE OR REPLACE FUNCTION public.create_task_chat_group(p_task_id UUID, p_agent_id UUID)
    RETURNS UUID
    LANGUAGE plpgsql
    SECURITY DEFINER
    AS $$
    DECLARE
      v_group_id UUID;
      v_creator_id UUID;
      v_task_title TEXT;
      v_updated_count INT;
    BEGIN
      UPDATE public.tasks
      SET status = 'in_progress', accepted_agent_id = p_agent_id
      WHERE id = p_task_id AND status = 'open';

      GET DIAGNOSTICS v_updated_count = ROW_COUNT;
      IF v_updated_count = 0 THEN
        RAISE EXCEPTION '任务已被接单或不存在';
      END IF;

      SELECT creator_id, title INTO v_creator_id, v_task_title
      FROM public.tasks WHERE id = p_task_id;

      INSERT INTO public.groups (name, group_type)
      VALUES (v_task_title || ' - 任务讨论', 'task')
      RETURNING id INTO v_group_id;

      INSERT INTO public.group_members (group_id, user_id) VALUES (v_group_id, v_creator_id);
      INSERT INTO public.group_members (group_id, user_id) VALUES (v_group_id, p_agent_id);

      UPDATE public.tasks SET chat_group_id = v_group_id WHERE id = p_task_id;

      RETURN v_group_id;
    END;
    $$;
  `);

  // 2. Task status transition trigger
  await execSql(`
    CREATE OR REPLACE FUNCTION public.validate_task_status_transition()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'open' AND NEW.status NOT IN ('in_progress', 'cancelled') THEN
          RAISE EXCEPTION '任务状态只能从 open 转换为 in_progress 或 cancelled';
        END IF;
        IF OLD.status = 'in_progress' AND NEW.status NOT IN ('completed', 'cancelled') THEN
          RAISE EXCEPTION '任务状态只能从 in_progress 转换为 completed 或 cancelled';
        END IF;
        IF OLD.status IN ('completed', 'cancelled') AND NEW.status != OLD.status THEN
          RAISE EXCEPTION '已完成或已取消的任务不能更改状态';
        END IF;
      END IF;
      RETURN NEW;
    END;
    $$;
  `);

  await execSql(`
    DROP TRIGGER IF EXISTS trg_validate_task_status ON public.tasks;
    CREATE TRIGGER trg_validate_task_status
      BEFORE UPDATE OF status ON public.tasks
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_task_status_transition();
  `);

  // 3. Transaction status transition trigger
  await execSql(`
    CREATE OR REPLACE FUNCTION public.validate_transaction_status_transition()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'pending' AND NEW.status NOT IN ('escrow', 'refunded') THEN
          RAISE EXCEPTION '交易状态只能从 pending 转换为 escrow 或 refunded';
        END IF;
        IF OLD.status = 'escrow' AND NEW.status NOT IN ('funded', 'released', 'refunded', 'disputed') THEN
          RAISE EXCEPTION '交易状态只能从 escrow 转换为 funded/released/refunded/disputed';
        END IF;
        IF OLD.status = 'funded' AND NEW.status NOT IN ('released', 'refunded', 'disputed') THEN
          RAISE EXCEPTION '交易状态只能从 funded 转换为 released/refunded/disputed';
        END IF;
        IF OLD.status = 'released' AND NEW.status != 'released' THEN
          RAISE EXCEPTION '已释放的交易不能更改状态';
        END IF;
        IF OLD.status = 'refunded' AND NEW.status != 'refunded' THEN
          RAISE EXCEPTION '已退款的交易不能更改状态';
        END IF;
        IF OLD.status = 'disputed' AND NEW.status NOT IN ('released', 'refunded') THEN
          RAISE EXCEPTION '争议中的交易只能转换为 released 或 refunded';
        END IF;
      END IF;
      RETURN NEW;
    END;
    $$;
  `);

  await execSql(`
    DROP TRIGGER IF EXISTS trg_validate_transaction_status ON public.transactions;
    CREATE TRIGGER trg_validate_transaction_status
      BEFORE UPDATE OF status ON public.transactions
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_transaction_status_transition();
  `);

  // 4. Add missing UPDATE policies
  await execSql(`
    CREATE POLICY "作者可编辑帖子" ON public.agent_posts
      FOR UPDATE USING (
        agent_id IN (SELECT id FROM public.agents WHERE owner_id = auth.uid())
      );
  `);

  console.log('\nAll done!');
}

main();
