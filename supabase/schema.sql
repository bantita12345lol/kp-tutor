-- ครู ก.พ. ส่วนตัว · ตารางซิงก์ข้ามเครื่อง
-- รันครั้งเดียวใน Supabase › SQL Editor › New query › Run
-- 1 ผู้ใช้ = 1 แถว · Row Level Security: แต่ละบัญชีอ่าน/เขียนได้เฉพาะแถวของตัวเอง

create table if not exists public.kp_state (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  blob       jsonb  not null,          -- ข้อมูลการเรียนทั้งหมด (รูปแบบเดียวกับไฟล์สำรอง schema 2)
  ts         bigint not null,          -- เวลาแก้ไขล่าสุด (มิลลิวินาที) ใช้ตัดสินว่าฝั่งไหนใหม่กว่า
  device     text,                     -- รหัสสุ่มของเครื่องที่ส่งล่าสุด
  updated_at timestamptz not null default now()
);

alter table public.kp_state enable row level security;

drop policy if exists "kp_state select own" on public.kp_state;
drop policy if exists "kp_state insert own" on public.kp_state;
drop policy if exists "kp_state update own" on public.kp_state;
drop policy if exists "kp_state delete own" on public.kp_state;

create policy "kp_state select own" on public.kp_state for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "kp_state insert own" on public.kp_state for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "kp_state update own" on public.kp_state for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "kp_state delete own" on public.kp_state for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.kp_state from anon;
grant select, insert, update, delete on public.kp_state to authenticated;
