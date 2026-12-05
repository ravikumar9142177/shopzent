-- 0050: initplan-friendly RLS expressions; auth.uid() is evaluated once per statement, not per row.
do $$
declare r record; u text; w text; stmt text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (position('auth.uid()' in coalesce(qual,'')) > 0 or position('auth.uid()' in coalesce(with_check,'')) > 0)
  loop
    u := case when r.qual is not null then ' USING (' || replace(r.qual, 'auth.uid()', '(select auth.uid())') || ')' else '' end;
    w := case when r.with_check is not null then ' WITH CHECK (' || replace(r.with_check, 'auth.uid()', '(select auth.uid())') || ')' else '' end;
    stmt := format('ALTER POLICY %I ON %I.%I%s%s', r.policyname, r.schemaname, r.tablename, u, w);
    execute stmt;
  end loop;
end $$;
