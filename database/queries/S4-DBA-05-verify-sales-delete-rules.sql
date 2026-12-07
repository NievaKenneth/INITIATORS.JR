-- S4-DBA-05: Verify delete rules for sales with details or payments
-- Source: HopeDB_audit.sql.txt, trg_check_children() and trg_block_hard_delete()
-- Safe verification: expected-failure updates/deletes are rolled back by
-- PL/pgSQL exception subtransactions. No test changes are committed.

-- 1. Confirm the sales protection triggers exist and are enabled.
SELECT
    t.tgname AS trigger_name,
    CASE t.tgenabled
        WHEN 'O' THEN 'enabled'
        WHEN 'D' THEN 'disabled'
        WHEN 'R' THEN 'replica'
        WHEN 'A' THEN 'always'
    END AS trigger_status
FROM pg_trigger AS t
WHERE t.tgrelid = 'sales'::regclass
  AND NOT t.tgisinternal
  AND t.tgname IN ('sales_bu_check', 'sales_bd_block')
ORDER BY t.tgname;

-- 2. Verify that a sale with active sales-detail rows cannot be soft-deleted.
DO $$
DECLARE
    v_transno VARCHAR(8);
    v_blocked BOOLEAN := FALSE;
BEGIN
    SELECT s.transno
      INTO v_transno
      FROM sales AS s
     WHERE NOT s.is_deleted
       AND EXISTS (
           SELECT 1
             FROM salesdetail AS sd
            WHERE sd.transno = s.transno
              AND NOT sd.is_deleted
       )
     ORDER BY s.transno
     LIMIT 1;

    IF v_transno IS NULL THEN
        RAISE EXCEPTION 'Test cannot run: no active sale with active sales-detail rows was found.';
    END IF;

    BEGIN
        UPDATE sales
           SET is_deleted = TRUE
         WHERE transno = v_transno;

    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE 'Cannot delete sales row:%active related record(s) still exist.%' THEN
            v_blocked := TRUE;
        ELSE
            RAISE;
        END IF;
    END;

    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: soft delete was not blocked for sale % with active sales details.', v_transno;
    END IF;

    RAISE NOTICE 'PASS: sale % with active sales details was protected.', v_transno;
END;
$$;

-- 3. Verify that a sale with active payment rows cannot be soft-deleted.
DO $$
DECLARE
    v_transno VARCHAR(8);
    v_blocked BOOLEAN := FALSE;
BEGIN
    SELECT s.transno
      INTO v_transno
      FROM sales AS s
     WHERE NOT s.is_deleted
       AND EXISTS (
           SELECT 1
             FROM payment AS p
            WHERE p.transno = s.transno
              AND NOT p.is_deleted
       )
     ORDER BY s.transno
     LIMIT 1;

    IF v_transno IS NULL THEN
        RAISE EXCEPTION 'Test cannot run: no active sale with active payment rows was found.';
    END IF;

    BEGIN
        UPDATE sales
           SET is_deleted = TRUE
         WHERE transno = v_transno;

    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE 'Cannot delete sales row:%active related record(s) still exist.%' THEN
            v_blocked := TRUE;
        ELSE
            RAISE;
        END IF;
    END;

    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: soft delete was not blocked for sale % with active payments.', v_transno;
    END IF;

    RAISE NOTICE 'PASS: sale % with active payments was protected.', v_transno;
END;
$$;

-- 4. Verify that a direct hard DELETE on sales is blocked.
DO $$
DECLARE
    v_transno VARCHAR(8);
    v_blocked BOOLEAN := FALSE;
BEGIN
    SELECT transno
      INTO v_transno
      FROM sales
     ORDER BY transno
     LIMIT 1;

    IF v_transno IS NULL THEN
        RAISE EXCEPTION 'Test cannot run: the sales table has no rows.';
    END IF;

    BEGIN
        DELETE FROM sales
         WHERE transno = v_transno;

    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE 'Hard delete/truncate not allowed on sales.%' THEN
            v_blocked := TRUE;
        ELSE
            RAISE;
        END IF;
    END;

    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: direct hard DELETE was not blocked for sale %.', v_transno;
    END IF;

    RAISE NOTICE 'PASS: direct hard DELETE on sales was blocked.';
END;
$$;
