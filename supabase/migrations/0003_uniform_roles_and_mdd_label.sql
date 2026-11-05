-- 0003_uniform_roles_and_mdd_label.sql
-- Adds school uniform roles and corrects the MDD coach label.
-- Safe to run whether or not 0002 has already been applied.

insert into public.roles (code, label) values
  ('school_uniform_supplier', 'School uniform supplier'),
  ('school_uniform_maker', 'School uniform maker'),
  ('school_mdd_coach', 'School Music, Dance and Drama (MDD) coach')
on conflict (code) do update set label = excluded.label;