--
-- PostgreSQL database dump
--

\restrict izxfoKMd4Fi4yPkFOOI4FVgt248SULW8UobiylZKfJ5Odf9OgFtjmPexwc3ol59

-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.11 (Debian 17.11-1.pgdg13+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'student',
    'teacher',
    'academic',
    'manager',
    'admin'
);


--
-- Name: grade_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.grade_status AS ENUM (
    'pending',
    'requested',
    'assigned',
    'submitted',
    'teacher_approved',
    'completed'
);


--
-- Name: activate_login_role(uuid, uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activate_login_role(p_session_id uuid, p_user_id uuid, p_role public.app_role) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved public.login_role_sessions;
begin
  if not exists (select 1 from auth.sessions where id = p_session_id and user_id = p_user_id)
    or not public.profile_has_role(p_user_id,p_role) then
    raise exception 'Invalid account, session or role';
  end if;
  insert into public.login_role_sessions(session_id,user_id,role)
    values(p_session_id,p_user_id,p_role) on conflict(session_id) do nothing;
  select * into saved from public.login_role_sessions where session_id = p_session_id;
  if saved.user_id is distinct from p_user_id or saved.role is distinct from p_role then
    raise exception 'Sign out and sign in again to choose another role';
  end if;
end;
$$;


--
-- Name: admin_academic_list(text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_academic_list(p_search text DEFAULT ''::text, p_page integer DEFAULT 1) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'ACADEMIC_FORBIDDEN'; end if;
  if p_search is null or length(p_search) > 150 or p_page is null or p_page not between 1 and 100000 then
    raise exception 'ACADEMIC_INVALID';
  end if;
  with filtered as (
    select id, full_name from public.profiles
    where public.profile_has_role(id, 'academic')
      and (trim(p_search) = '' or position(lower(trim(p_search)) in lower(full_name)) > 0)
  ), paged as (
    select id, full_name from filtered order by full_name, id limit 50 offset (p_page - 1) * 50
  )
  select jsonb_build_object('total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(to_jsonb(p) order by p.full_name,p.id) from paged p),'[]'::jsonb))
    into result;
  return result;
end;
$$;


--
-- Name: admin_account_list(public.app_role, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_account_list(p_role public.app_role, p_search text DEFAULT ''::text, p_page integer DEFAULT 1) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb;
begin
  result:=public.admin_account_list_before_registry(p_role,p_search,p_page);
  return jsonb_set(result,'{items}',coalesce((select jsonb_agg(item || jsonb_build_object(
    'learning_subject_group',p.learning_subject_group,'has_auth',exists(select 1 from auth.users where id=p.id)) order by ord)
    from jsonb_array_elements(result->'items') with ordinality e(item,ord)
    join public.profiles p on p.id=(item->>'id')::uuid),'[]'::jsonb));
end;
$$;


--
-- Name: admin_account_list_before_registry(public.app_role, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_account_list_before_registry(p_role public.app_role, p_search text DEFAULT ''::text, p_page integer DEFAULT 1) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_role is null or p_role not in ('teacher','academic','manager')
    or p_search is null or length(p_search)>150 or p_page is null or p_page not between 1 and 100000 then
    raise exception 'ACCOUNT_INVALID';
  end if;
  with filtered as (
    select id,full_name,name_prefix,first_name,last_name,username,account_revision
    from public.profiles where public.profile_has_role(id,p_role)
      and (position(lower(trim(p_search)) in lower(full_name))>0
        or position(lower(trim(p_search)) in coalesce(username,''))>0)
  ), paged as (
    select * from filtered order by full_name,id limit 50 offset (p_page-1)*50
  ) select jsonb_build_object('total',(select count(*) from filtered),
    'items',coalesce((select jsonb_agg(to_jsonb(p) order by full_name,id) from paged p),'[]'::jsonb)) into result;
  return result;
end;
$$;


--
-- Name: admin_add_academic_teacher(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_add_academic_teacher(p_id uuid, p_expected_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles; merged public.app_role[];
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACADEMIC_FORBIDDEN'; end if;
  select * into target from public.profiles where id = p_id for update;
  if not found or not public.profile_has_role(p_id,'teacher')
    or p_expected_name is null or target.full_name is distinct from p_expected_name then
    raise exception 'ACADEMIC_TEACHER_CHANGED';
  end if;
  if public.profile_has_role(p_id,'academic') then return; end if;
  select array_agg(distinct r) into merged from (
    select target.role as r union select role from public.profile_roles where profile_id=p_id
    union select 'academic'::public.app_role
  ) roles;
  perform public.set_staff_roles(p_id,merged);
end;
$$;


--
-- Name: admin_begin_staff_auth_reset(uuid, public.app_role, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_begin_staff_auth_reset(p_id uuid, p_role public.app_role, p_expected_revision integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles; operation public.staff_auth_resets;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_id is null or p_role is null or p_role not in ('teacher','academic') or p_expected_revision is null or p_expected_revision<0 then raise exception 'ACCOUNT_INVALID'; end if;
  select * into target from public.profiles where id=p_id for update;
  if not found or not public.profile_has_role(p_id,p_role) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if p_id=auth.uid() or public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  select * into operation from public.staff_auth_resets where profile_id=p_id;
  if found and operation.stage<>'complete' then
    return jsonb_build_object('token',operation.token,'stage',operation.stage,'account_revision',target.account_revision);
  end if;
  if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  if not exists(select 1 from auth.users where id=p_id) then
    return jsonb_build_object('stage','complete','account_revision',target.account_revision);
  end if;
  if target.staff_citizen_hash is null then raise exception 'REGISTRY_IDENTITY_MISSING'; end if;
  insert into public.staff_auth_resets(profile_id,token,actor_id,stage) values(p_id,gen_random_uuid(),auth.uid(),'files')
    on conflict(profile_id) do update set token=excluded.token,actor_id=excluded.actor_id,stage='files',created_at=now()
    returning * into operation;
  perform set_config('app.staff_reset_token',operation.token::text,true);
  update public.profiles set auth_generation=auth_generation+1 where id=p_id returning * into target;
  delete from auth.sessions where user_id=p_id;
  delete from public.push_subscriptions where user_id=p_id;
  return jsonb_build_object('token',operation.token,'stage',operation.stage,'account_revision',target.account_revision);
end;
$$;


--
-- Name: admin_create_academic_profile(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_create_academic_profile(p_id uuid, p_profile jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACADEMIC_FORBIDDEN'; end if;
  if p_id is null or jsonb_typeof(p_profile) is distinct from 'object'
    or coalesce(length(trim(p_profile->>'name_prefix')),0) not between 1 and 40
    or coalesce(length(trim(p_profile->>'first_name')),0) not between 1 and 80
    or coalesce(length(trim(p_profile->>'last_name')),0) not between 1 and 80
    or coalesce(p_profile->>'citizen_id_encrypted','') !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$' then
    raise exception 'ACADEMIC_INVALID';
  end if;
  insert into public.profiles(id,role,full_name,name_prefix,first_name,last_name,citizen_id_encrypted)
  values(p_id,'academic',trim(p_profile->>'name_prefix') || trim(p_profile->>'first_name') || ' ' || trim(p_profile->>'last_name'),
    trim(p_profile->>'name_prefix'),trim(p_profile->>'first_name'),trim(p_profile->>'last_name'),p_profile->>'citizen_id_encrypted');
  insert into public.audit_log(actor_id,action) values(auth.uid(),'academic_created:' || p_id::text);
end;
$_$;


--
-- Name: admin_create_manager_profile(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_create_manager_profile(p_id uuid, p_profile jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare display_name text;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_id is null or jsonb_typeof(p_profile) is distinct from 'object'
    or coalesce(length(trim(p_profile->>'name_prefix')),0) not between 1 and 40
    or coalesce(length(trim(p_profile->>'first_name')),0) not between 1 and 80
    or coalesce(length(trim(p_profile->>'last_name')),0) not between 1 and 80
    or coalesce(p_profile->>'username','') !~ '^[a-z][a-z0-9_.-]{2,39}$' then raise exception 'ACCOUNT_INVALID'; end if;
  display_name := trim(p_profile->>'name_prefix') || trim(p_profile->>'first_name') || ' ' || trim(p_profile->>'last_name');
  if length(display_name)>150 then raise exception 'ACCOUNT_INVALID'; end if;
  insert into public.profiles(id,role,full_name,name_prefix,first_name,last_name,username)
    values(p_id,'manager',display_name,trim(p_profile->>'name_prefix'),trim(p_profile->>'first_name'),trim(p_profile->>'last_name'),p_profile->>'username');
  insert into public.audit_log(actor_id,action) values(auth.uid(),'manager_created:' || p_id::text);
end;
$_$;


--
-- Name: admin_delete_account(uuid, public.app_role, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_delete_account(p_id uuid, p_role public.app_role, p_expected_revision integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles; remaining public.app_role[]; actor uuid:=auth.uid();
begin
  if actor is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_role is null or p_role not in ('student','teacher','academic','manager') or p_id is null
    or p_expected_revision is null or p_expected_revision<0 then raise exception 'ACCOUNT_INVALID'; end if;
  if p_id=actor then raise exception 'ACCOUNT_PROTECTED'; end if;
  -- Match the import/archive lock order. Only the short database mutation holds
  -- this lock; resetting Auth never locks grade tables.
  perform 1 from public.site_schedule where id=1 for share;
  lock table public.grade_records in share row exclusive mode;
  select * into target from public.profiles where id=p_id for update;
  if not found or not public.profile_has_role(p_id,p_role) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  if exists(select 1 from public.grade_records where status<>'completed'
    and (student_id=p_id or teacher_id @> array[p_id])) then raise exception 'ACCOUNT_OUTSTANDING'; end if;
  select array_agg(r order by r::text) into remaining from (
    select target.role r union select role from public.profile_roles where profile_id=p_id
  ) roles where r<>p_role;
  if coalesce(cardinality(remaining),0)>0 then
    delete from public.profile_roles where profile_id=p_id and role in (p_role,remaining[1]);
    update public.profiles set role=remaining[1],auth_generation=auth_generation+1 where id=p_id;
    -- Revoke only the removed role's sessions. Other role sessions still work.
    delete from auth.sessions where id in (
      select session_id from public.login_role_sessions where user_id=p_id and role=p_role
    );
  else
    delete from auth.sessions where user_id=p_id;
    update public.audit_log set deleted_actor_id=coalesce(deleted_actor_id,actor_id),
      deleted_actor_name=coalesce(deleted_actor_name,target.full_name),actor_id=null where actor_id=p_id;
    delete from public.profiles where id=p_id;
  end if;
  insert into public.audit_log(actor_id,action) values(actor,'account_role_deleted:' || p_role::text || ':' || p_id::text);
  return jsonb_build_object('deleted',true,'removed_role',p_role,'profile_retained',coalesce(cardinality(remaining),0)>0);
end;
$$;


--
-- Name: admin_delete_account_before_registry(uuid, public.app_role, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_delete_account_before_registry(p_id uuid, p_role public.app_role, p_expected_revision integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles; actor uuid := auth.uid();
begin
  if actor is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_id is null or p_role is null or p_role not in ('student','teacher','academic','manager')
    or p_expected_revision is null or p_expected_revision<0 then raise exception 'ACCOUNT_INVALID'; end if;
  if p_id=actor then raise exception 'ACCOUNT_PROTECTED'; end if;
  perform 1 from public.site_schedule where id=1 for share;
  lock table public.grade_records,public.grade_record_history,public.grade_reset_history,
    public.grade_corrections,public.assignment_files,storage.objects in share row exclusive mode;
  select * into target from public.profiles where id=p_id for update;
  if not found then
    if not exists(select 1 from auth.users where id=p_id) then return jsonb_build_object('deleted',true); end if;
    raise exception 'ACCOUNT_NOT_FOUND';
  end if;
  if not public.profile_has_role(p_id,p_role) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  if exists(select 1 from public.grade_records where student_id=p_id or teacher_id @> array[p_id])
    or exists(select 1 from public.grade_record_history where student_id=p_id or teacher_id @> array[p_id])
    or exists(select 1 from public.grade_reset_history where student_id=p_id or teacher_id @> array[p_id])
    or exists(select 1 from public.grade_corrections where student_id=p_id or teacher_id @> array[p_id] or changed_by=p_id)
    or exists(select 1 from public.assignment_files where uploaded_by=p_id) then raise exception 'ACCOUNT_REFERENCED'; end if;
  if exists(select 1 from storage.objects o where to_jsonb(o)->>'owner_id'=p_id::text or to_jsonb(o)->>'owner'=p_id::text) then
    raise exception 'ACCOUNT_REFERENCED'; end if;
  update public.audit_log set deleted_actor_id=coalesce(deleted_actor_id,actor_id),
    deleted_actor_name=coalesce(deleted_actor_name,target.full_name),actor_id=null where actor_id=p_id;
  delete from public.profiles where id=p_id;
  delete from auth.users where id=p_id;
  insert into public.audit_log(actor_id,action) values(actor,'account_deleted:' || p_role::text || ':' || p_id::text);
  return jsonb_build_object('deleted',true);
end;
$$;


--
-- Name: admin_delete_outstanding_grades(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_delete_outstanding_grades(p_record_ids uuid[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target_record_id uuid;
  deleted_id uuid;
  requested_count integer;
  matching_count integer;
  deleted_count integer := 0;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then
    raise exception 'ไม่มีสิทธิ์ลบรายการผลการเรียน';
  end if;
  if p_record_ids is null or cardinality(p_record_ids) not between 1 and 50
    or array_position(p_record_ids, null) is not null
    or cardinality(p_record_ids) <> (select count(distinct id) from unnest(p_record_ids) id) then
    raise exception 'กรุณาเลือกรายการที่ต้องการลบ 1–50 รายการ';
  end if;

  -- Keep the same lock ordering as period closing and grade imports.
  perform 1 from public.site_schedule where id = 1 for share;
  lock table public.grade_records in share row exclusive mode;
  requested_count := cardinality(p_record_ids);
  select count(*) into matching_count from public.grade_records
    where id = any(p_record_ids) and status <> 'completed';
  if matching_count <> requested_count then
    raise exception 'OUTSTANDING_CHANGED';
  end if;

  foreach target_record_id in array p_record_ids loop
    insert into public.admin_deleted_grade_records(
      original_record_id, deleted_by, record_snapshot,
      reset_history_snapshot, corrections_snapshot
    )
    select g.id, auth.uid(), to_jsonb(g), coalesce((
      select jsonb_agg(to_jsonb(r) order by r.reset_at, r.id)
      from public.grade_reset_history r where r.record_id = g.id
    ), '[]'::jsonb), coalesce((
      select jsonb_agg(to_jsonb(c) order by c.changed_at, c.id)
      from public.grade_corrections c where c.record_id = g.id
    ), '[]'::jsonb)
    from public.grade_records g where g.id = target_record_id
    returning id into deleted_id;

    update public.assignment_files f set deleted_record_id = deleted_id, record_id = null
      where f.record_id = target_record_id;
    update public.grade_assignments a set deleted_record_id = deleted_id, record_id = null
      where a.record_id = target_record_id;
    update public.audit_log a set deleted_record_id = deleted_id, record_id = null
      where a.record_id = target_record_id;
    insert into public.audit_log(actor_id, deleted_record_id, action)
      values (auth.uid(), deleted_id, 'admin_deleted_grade_record');
    delete from public.grade_records where id = target_record_id;
    deleted_count := deleted_count + 1;
  end loop;

  return jsonb_build_object('deleted', deleted_count);
end;
$$;


--
-- Name: admin_edit_account(uuid, public.app_role, integer, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_edit_account(p_id uuid, p_role public.app_role, p_expected_revision integer, p_changes jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb; teacher public.profiles;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_role='teacher' then
    if p_changes ? 'learning_subject_group' and coalesce(length(trim(p_changes->>'learning_subject_group')),0) not between 1 and 200 then raise exception 'ACCOUNT_INVALID'; end if;
    perform 1 from public.site_schedule where id=1 for share;
    lock table public.grade_records in share row exclusive mode;
    select * into teacher from public.profiles where id=p_id for update;
    if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  elsif p_changes ? 'learning_subject_group' then raise exception 'ACCOUNT_INVALID'; end if;
  result := public.admin_edit_account_before_registry(p_id,p_role,p_expected_revision,p_changes-'learning_subject_group');
  if p_role='teacher' then
    if p_changes ? 'learning_subject_group' then
      update public.profiles set learning_subject_group=trim(p_changes->>'learning_subject_group') where id=p_id;
    end if;
    select * into teacher from public.profiles where id=p_id;
    result := result || jsonb_build_object('learning_subject_group',teacher.learning_subject_group,'account_revision',teacher.account_revision,
      'has_auth',exists(select 1 from auth.users where id=p_id));
  end if;
  return result;
end;
$$;


--
-- Name: admin_edit_account_before_registry(uuid, public.app_role, integer, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_edit_account_before_registry(p_id uuid, p_role public.app_role, p_expected_revision integer, p_changes jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare target public.profiles; display_name text;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_id is null or p_role is null or p_role not in ('student','teacher','academic','manager')
    or p_expected_revision is null or p_expected_revision<0 or jsonb_typeof(p_changes) is distinct from 'object'
    or coalesce(length(trim(p_changes->>'name_prefix')),0) not between 1 and 40
    or coalesce(length(trim(p_changes->>'first_name')),0) not between 1 and 80
    or coalesce(length(trim(p_changes->>'last_name')),0) not between 1 and 80
    or exists(select 1 from jsonb_object_keys(p_changes) k where k not in ('name_prefix','first_name','last_name','classroom','roll_number')) then
    raise exception 'ACCOUNT_INVALID';
  end if;
  if p_role='student' and (coalesce(p_changes->>'classroom','') !~ '^ม[.][1-6]/[1-9]\d{0,2}$'
    or coalesce((p_changes->>'roll_number')::integer,0) not between 1 and 999) then raise exception 'ACCOUNT_INVALID'; end if;
  display_name:=trim(p_changes->>'name_prefix') || trim(p_changes->>'first_name') || ' ' || trim(p_changes->>'last_name');
  if length(display_name)>150 then raise exception 'ACCOUNT_INVALID'; end if;
  perform 1 from public.site_schedule where id=1 for share;
  lock table public.grade_records in share row exclusive mode;
  select * into target from public.profiles where id=p_id for update;
  if not found or not public.profile_has_role(p_id,p_role) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if p_id=auth.uid() or public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  update public.profiles set full_name=display_name,name_prefix=trim(p_changes->>'name_prefix'),
    first_name=trim(p_changes->>'first_name'),last_name=trim(p_changes->>'last_name'),
    classroom=case when p_role='student' then p_changes->>'classroom' else classroom end,
    roll_number=case when p_role='student' then (p_changes->>'roll_number')::integer else roll_number end
    where id=p_id returning * into target;
  if p_role='student' then
    update public.grade_records set student_name=display_name where student_id=p_id;
  elsif public.profile_has_role(p_id,'teacher') then
    update public.grade_records g set teacher_name=(select array_agg(
      case when t.id=p_id then display_name else g.teacher_name[t.ord::integer] end order by t.ord)
      from unnest(g.teacher_id) with ordinality t(id,ord)) where g.teacher_id @> array[p_id];
  end if;
  insert into public.audit_log(actor_id,action) values(auth.uid(),'account_edited:' || p_id::text);
  return jsonb_build_object('id',target.id,'full_name',target.full_name,'name_prefix',target.name_prefix,
    'first_name',target.first_name,'last_name',target.last_name,'account_revision',target.account_revision,
    'student_code',target.student_code,'classroom',target.classroom,'roll_number',target.roll_number,
    'username',target.username,'has_auth',exists(select 1 from auth.users where id=p_id));
end;
$_$;


--
-- Name: admin_finish_manager_password_reset(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_finish_manager_password_reset(p_id uuid, p_expected_revision integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.admin_manager_password_target(p_id,p_expected_revision);
  delete from auth.sessions where user_id=p_id;
  insert into public.audit_log(actor_id,action) values(auth.uid(),'manager_password_changed:' || p_id::text);
end;
$$;


--
-- Name: admin_manager_password_target(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_manager_password_target(p_id uuid, p_expected_revision integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  select * into target from public.profiles where id=p_id;
  if not found or target.role<>'manager' then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if p_expected_revision is null or target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
end;
$$;


--
-- Name: admin_outstanding_grade_list(text, integer, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_outstanding_grade_list(p_search text DEFAULT ''::text, p_level integer DEFAULT NULL::integer, p_classroom text DEFAULT NULL::text, p_page integer DEFAULT 1) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare result jsonb;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then
    raise exception 'ไม่มีสิทธิ์ดูรายการผลการเรียน';
  end if;
  if p_search is null or length(trim(p_search)) > 100
    or (p_level is not null and p_level not between 1 and 6)
    or (p_classroom is not null and length(trim(p_classroom)) not between 1 and 40)
    or p_page is null or p_page not between 1 and 100000 then
    raise exception 'ตัวกรองรายการผลการเรียนไม่ถูกต้อง';
  end if;

  with parsed as (
    select g.*,
      ((regexp_match(g.classroom, '^ม[.]\s*([1-6])/([0-9]+)$'))[1])::integer as level,
      ((regexp_match(g.classroom, '^ม[.]\s*([1-6])/([0-9]+)$'))[2])::numeric as room
    from public.grade_records g
    where g.status <> 'completed'
  ), filtered as (
    select * from parsed g
    where (p_level is null or g.level = p_level)
      and (p_classroom is null or g.classroom = trim(p_classroom))
      and (
        trim(p_search) = ''
        or strpos(lower(g.student_name), lower(trim(p_search))) > 0
        or strpos(g.student_code, trim(p_search)) > 0
        or strpos(lower(g.course_code), lower(trim(p_search))) > 0
        or strpos(lower(g.course_name), lower(trim(p_search))) > 0
        or exists (
          select 1 from unnest(g.teacher_name) teacher
          where strpos(lower(teacher), lower(trim(p_search))) > 0
        )
      )
  ), page_rows as (
    select * from filtered
    order by level nulls last, room nulls last, classroom,
      roll_number, student_code, course_code, id
    limit 50 offset (p_page - 1) * 50
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(to_jsonb(p) - 'level' - 'room' order by
        level nulls last, room nulls last, classroom, roll_number,
        student_code, course_code, id)
      from page_rows p
    ), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'classrooms', coalesce((
      select jsonb_agg(classroom order by level nulls last, room nulls last, classroom)
      from (
        select distinct classroom, level, room from parsed
        where classroom is not null and (p_level is null or level = p_level)
      ) rooms
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$_$;


--
-- Name: admin_reset_academic(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reset_academic(p_id uuid, p_expected_name text) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.admin_reset_staff(p_id,p_expected_name,'academic');
$$;


--
-- Name: admin_reset_staff(uuid, text, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reset_staff(p_id uuid, p_expected_name text, p_role public.app_role) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'TEACHER_RESET_FORBIDDEN'; end if;
  if p_id=auth.uid() then raise exception 'TEACHER_RESET_SELF'; end if;
  if p_role is null or p_role not in ('teacher','academic') then raise exception 'TEACHER_RESET_INVALID'; end if;
  if public.profile_has_role(p_id,p_role) and public.profile_has_role(p_id,'teacher') then
    return public.admin_reset_teacher(p_id,p_expected_name);
  end if;
  return public.admin_reset_staff_before_registry(p_id,p_expected_name,p_role);
end;
$$;


--
-- Name: admin_reset_staff_before_registry(uuid, text, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reset_staff_before_registry(p_id uuid, p_expected_name text, p_role public.app_role) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare teacher public.profiles; actor uuid := auth.uid();
begin
  if actor is null or public.my_role() is distinct from 'admin' then
    raise exception 'TEACHER_RESET_FORBIDDEN';
  end if;
  if p_role is null or p_role not in ('teacher','academic') or p_id is null or p_expected_name is null or length(p_expected_name) not between 1 and 150 then
    raise exception 'TEACHER_RESET_INVALID';
  end if;
  if p_id = actor then raise exception 'TEACHER_RESET_SELF'; end if;

  -- Follow the schedule/import lock order, then prevent new references between
  -- checking the teacher and deleting the account. Resets are rare single-user operations.
  perform 1 from public.site_schedule where id = 1 for share;
  lock table public.grade_records, public.grade_record_history,
    public.grade_reset_history, public.grade_corrections,
    public.assignment_files, storage.objects in share row exclusive mode;

  if public.my_role() is distinct from 'admin' then
    raise exception 'TEACHER_RESET_FORBIDDEN';
  end if;
  select * into teacher from public.profiles where id = p_id for update;
  if not found then
    -- Retrying a request whose successful response was lost is safe.
    if not exists (select 1 from auth.users where id = p_id) then
      return jsonb_build_object('deleted',true);
    end if;
    raise exception 'TEACHER_RESET_NOT_FOUND';
  end if;
  if not public.profile_has_role(p_id,p_role) then
    raise exception 'TEACHER_RESET_NOT_TEACHER';
  end if;
  if teacher.full_name is distinct from p_expected_name then
    raise exception 'TEACHER_RESET_CHANGED';
  end if;
  if exists (select 1 from public.grade_records where teacher_id @> array[p_id] or student_id = p_id)
    or exists (select 1 from public.grade_record_history where teacher_id @> array[p_id] or student_id = p_id)
    or exists (select 1 from public.grade_reset_history where teacher_id @> array[p_id] or student_id = p_id)
    or exists (select 1 from public.grade_corrections where teacher_id @> array[p_id] or student_id = p_id or changed_by = p_id)
    or exists (select 1 from public.assignment_files where uploaded_by = p_id) then
    raise exception 'TEACHER_RESET_REFERENCED';
  end if;
  -- Storage has used both owner and owner_id. Do not delete files or orphan their
  -- ownership; avoid depending on either optional/deprecated column directly.
  if exists (select 1 from storage.objects o
    where to_jsonb(o)->>'owner_id' = p_id::text or to_jsonb(o)->>'owner' = p_id::text) then
    raise exception 'TEACHER_RESET_STORAGE';
  end if;

  update public.audit_log
    set deleted_actor_id = coalesce(deleted_actor_id,actor_id),
        deleted_actor_name = coalesce(deleted_actor_name,teacher.full_name),
        actor_id = null
    where actor_id = p_id;
  delete from public.profiles where id = p_id;
  delete from auth.users where id = p_id;
  insert into public.audit_log(actor_id,action)
    values(actor,p_role::text || '_account_reset:' || p_id::text);
  return jsonb_build_object('deleted',true);
end;
$$;


--
-- Name: admin_reset_teacher(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reset_teacher(p_id uuid, p_expected_name text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare teacher public.profiles;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'TEACHER_RESET_FORBIDDEN'; end if;
  if p_id=auth.uid() then raise exception 'TEACHER_RESET_SELF'; end if;
  perform 1 from public.site_schedule where id=1 for share;
  lock table storage.objects in share row exclusive mode;
  select * into teacher from public.profiles where id=p_id for update;
  if not found then raise exception 'TEACHER_RESET_NOT_FOUND'; end if;
  if not public.profile_has_role(p_id,'teacher') then raise exception 'TEACHER_RESET_NOT_TEACHER'; end if;
  if teacher.full_name is distinct from p_expected_name then raise exception 'TEACHER_RESET_CHANGED'; end if;
  return public.reset_teacher_registry(p_id,teacher.account_revision);
end;
$$;


--
-- Name: admin_save_student(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_save_student(p_id uuid, p_student jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare existing public.profiles; display_name text; existed boolean;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบเท่านั้นที่เพิ่มนักเรียนได้'; end if;
  if p_id is null or jsonb_typeof(p_student) is distinct from 'object'
    or coalesce(p_student->>'student_code','') !~ '^\d{5,10}$'
    or coalesce(length(p_student->>'name_prefix'),0) not between 1 and 40
    or coalesce(length(p_student->>'first_name'),0) not between 1 and 80
    or coalesce(length(p_student->>'last_name'),0) not between 1 and 80
    or coalesce(p_student->>'classroom','') !~ '^ม[.][1-6]/[1-9]\d{0,2}$'
    or coalesce((p_student->>'roll_number')::integer,0) not between 1 and 999 then
    raise exception 'ข้อมูลนักเรียนไม่ถูกต้อง';
  end if;
  display_name := (p_student->>'name_prefix') || (p_student->>'first_name') || ' ' || (p_student->>'last_name');
  if length(display_name) > 150 then raise exception 'ชื่อรวมยาวเกิน 150 ตัวอักษร'; end if;
  select * into existing from public.profiles where id = p_id for update;
  existed := found;
  if existed and (existing.role <> 'student' or existing.student_code <> p_student->>'student_code') then
    raise exception 'ไม่สามารถเปลี่ยนประเภทบัญชีหรือรหัสนักเรียนเดิมได้';
  end if;
  insert into public.profiles(id,role,student_code,full_name,classroom,name_prefix,first_name,last_name,roll_number)
  values(p_id,'student',p_student->>'student_code',display_name,p_student->>'classroom',p_student->>'name_prefix',
    p_student->>'first_name',p_student->>'last_name',(p_student->>'roll_number')::integer)
  on conflict(id) do update set full_name=excluded.full_name, classroom=excluded.classroom,
    name_prefix=excluded.name_prefix, first_name=excluded.first_name, last_name=excluded.last_name, roll_number=excluded.roll_number;
  insert into public.audit_log(actor_id,action) values(auth.uid(),case when existed then 'student_updated' else 'student_created' end);
end;
$_$;


--
-- Name: admin_set_student_status(jsonb, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_student_status(p_students jsonb, p_status text, p_year integer DEFAULT NULL::integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare wanted integer; matched integer; changed integer; graduated integer; not_graduated jsonb;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'STUDENT_LIFECYCLE_FORBIDDEN'; end if;
  if p_status is null or p_status not in ('active','graduated','transferred','not_graduated') or jsonb_typeof(p_students) is distinct from 'array' then
    raise exception 'STUDENT_LIFECYCLE_INVALID';
  end if;
  wanted := jsonb_array_length(p_students);
  if wanted not between 1 and 10000 or (p_status='active' and p_year is not null)
    or (p_status<>'active' and (p_year is null or p_year not between 2500 and 2800))
    or exists(select 1 from jsonb_array_elements(p_students) s where jsonb_typeof(s) is distinct from 'object'
      or coalesce(s->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      or coalesce(s->>'revision','') !~ '^[0-9]{1,10}$') then raise exception 'STUDENT_LIFECYCLE_INVALID'; end if;
  if (select count(distinct (s->>'id')::uuid) from jsonb_array_elements(p_students) s)<>wanted then raise exception 'STUDENT_LIFECYCLE_INVALID'; end if;
  -- Match the lock order used by imports, account edits and closing the grading period.
  perform 1 from public.site_schedule where id=1 for share;
  lock table public.grade_records in share row exclusive mode;
  -- Deterministic locks and revisions prevent stale selections overwriting imports/edits.
  perform 1 from public.profiles p
    where p.id in (select (s->>'id')::uuid from jsonb_array_elements(p_students) s)
    order by p.id for update of p;
  select count(*) into matched
    from public.profiles p
    join jsonb_array_elements(p_students) s on p.id=(s->>'id')::uuid
    where p.role='student' and p.account_revision=(s->>'revision')::bigint;
  if matched<>wanted then raise exception 'STUDENT_LIFECYCLE_CHANGED'; end if;

  with req as (
    select (s->>'id')::uuid as id from jsonb_array_elements(p_students) s
  ), outstanding as (
    select g.student_id, count(*) as n from public.grade_records g
    where g.status<>'completed' and g.student_id in (select id from req)
    group by g.student_id
  ), plan as (
    select p.id,p.student_code,p.full_name,p.classroom,p.student_status,p.student_status_year,
      coalesce(o.n,0) as outstanding_count,
      case when p_status='graduated' and coalesce(o.n,0)>0 then 'not_graduated' else p_status end as actual_status
    from public.profiles p join req r on r.id=p.id left join outstanding o on o.student_id=p.id
  ), changed_rows as (
    select * from plan
    where student_status is distinct from actual_status or student_status_year is distinct from p_year
  ), updated as (
    update public.profiles p
    set student_status=c.actual_status,student_status_year=p_year,student_status_changed_at=now()
    from changed_rows c where p.id=c.id
    returning p.id
  ), audited as (
    insert into public.audit_log(actor_id,action)
    select auth.uid(),'student_status_changed:' || jsonb_build_object(
      'id',c.id,'student_code',c.student_code,'classroom',c.classroom,
      'from',c.student_status,'from_year',c.student_status_year,'to',c.actual_status,'requested',p_status,'year',p_year)::text
    from changed_rows c order by c.id
    returning 1
  ) select
      (select count(*) from updated),
      (select count(*) from changed_rows where actual_status='graduated'),
      coalesce((select jsonb_agg(jsonb_build_object(
        'id',id,'student_code',student_code,'full_name',full_name,'outstanding_count',outstanding_count) order by id)
        from plan where p_status='graduated' and outstanding_count>0),'[]'::jsonb)
    into changed, graduated, not_graduated
    from (select count(*) from audited) a;

  return jsonb_build_object('updated',changed,'graduated',graduated,'notGraduated',not_graduated);
end;
$_$;


--
-- Name: admin_student_import_summary(text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_student_import_summary(p_codes text[]) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare existing integer; archived integer;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'STUDENT_LIFECYCLE_FORBIDDEN'; end if;
  if p_codes is null or cardinality(p_codes) not between 1 and 2000
    or exists(select 1 from unnest(p_codes) c where c is null or c !~ '^\d{5,10}$')
    or (select count(distinct c) from unnest(p_codes) c)<>cardinality(p_codes) then raise exception 'STUDENT_LIFECYCLE_INVALID'; end if;
  select count(*),count(*) filter(where student_status<>'active') into existing,archived
    from public.profiles where role='student' and student_code=any(p_codes);
  return jsonb_build_object('created',cardinality(p_codes)-existing,'updated',existing,'archived',archived);
end;
$_$;


--
-- Name: admin_student_lifecycle_list(text, text, integer, text, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_student_lifecycle_list(p_search text DEFAULT ''::text, p_status text DEFAULT 'active'::text, p_level integer DEFAULT NULL::integer, p_classroom text DEFAULT NULL::text, p_page integer DEFAULT 1, p_page_size integer DEFAULT 50) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare result jsonb;
begin
  if auth.uid() is null or public.my_role() is distinct from 'admin' then raise exception 'STUDENT_LIFECYCLE_FORBIDDEN'; end if;
  if p_status is null or p_status not in ('all','active','graduated','transferred','not_graduated') or p_search is null or length(p_search)>150
    or (p_level is not null and p_level not between 1 and 6) or length(p_classroom)>40
    or p_page is null or p_page not between 1 and 100000 or p_page_size is null or p_page_size not in (50,10000) then
    raise exception 'STUDENT_LIFECYCLE_INVALID';
  end if;
  with students as (
    select id,student_code,full_name,classroom,roll_number,account_revision,student_status,student_status_year,
      ((regexp_match(classroom,'^(?:ม[.]\s*)?([1-6])(?:/|$)'))[1])::integer as level,
      ((regexp_match(classroom,'^(?:ม[.]\s*)?[1-6]/([0-9]+)$'))[1])::numeric as room
    from public.profiles where role='student'
  ), filtered as (
    select * from students where (p_status='all' or student_status=p_status)
      and (p_level is null or level=p_level) and (p_classroom is null or classroom=p_classroom)
      and (strpos(lower(full_name),lower(trim(p_search)))>0 or strpos(student_code,trim(p_search))>0)
  ), paged as (
    select id,student_code,full_name,classroom,roll_number,account_revision,student_status,student_status_year,level,room
    from filtered order by level nulls last,room nulls last,case when room is null then classroom end nulls last,roll_number nulls last,student_code,id limit p_page_size offset (p_page-1)*p_page_size
  ) select jsonb_build_object(
    'items',coalesce((select jsonb_agg(to_jsonb(p)-'level'-'room' order by level nulls last,room nulls last,case when room is null then classroom end nulls last,roll_number nulls last,student_code,id) from paged p),'[]'::jsonb),
    'total',(select count(*) from filtered),
    'classrooms',coalesce((select jsonb_agg(classroom order by level nulls last,room nulls last,classroom) from (select distinct classroom,level,room from students where classroom is not null and (p_level is null or level=p_level)) c),'[]'::jsonb),
    'counts',jsonb_build_object('not_graduated',(select count(*) from students where student_status='not_graduated'),'active',(select count(*) from students where student_status='active'),
      'graduated',(select count(*) from students where student_status='graduated'),'transferred',(select count(*) from students where student_status='transferred'))
  ) into result;
  return result;
end;
$_$;


--
-- Name: admin_student_list(text, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_student_list(p_search text DEFAULT ''::text, p_level integer DEFAULT NULL::integer, p_page integer DEFAULT 1, p_classroom text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare result jsonb;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบเท่านั้นที่ดูรายชื่อนักเรียนได้'; end if;
  if p_search is null or length(p_search)>150 or p_page is null or p_page not between 1 and 100000
    or (p_level is not null and p_level not between 1 and 6)
    or (p_classroom is not null and length(trim(p_classroom)) not between 1 and 40) then raise exception 'ตัวกรองไม่ถูกต้อง'; end if;
  with students as (
    select id,student_code,full_name,classroom,name_prefix,first_name,last_name,roll_number,account_revision,
      ((regexp_match(classroom,'^(?:ม[.]\s*)?([1-6])(?:/|$)'))[1])::integer as level,
      ((regexp_match(classroom,'^(?:ม[.]\s*)?[1-6]/([0-9]+)$'))[1])::numeric as room
    from public.profiles where role='student' and student_status='active'
  ), filtered as (
    select * from students where (p_level is null or level=p_level) and (p_classroom is null or classroom=p_classroom)
      and (strpos(lower(full_name),lower(trim(p_search)))>0 or strpos(student_code,trim(p_search))>0)
  ), page as (
    select id,student_code,full_name,classroom,name_prefix,first_name,last_name,roll_number,account_revision,level,room from filtered
    order by level nulls last,room nulls last,case when room is null then classroom end nulls last,roll_number nulls last,student_code,id limit 50 offset (p_page-1)*50
  ) select jsonb_build_object('total',(select count(*) from filtered),
    'items',coalesce((select jsonb_agg(to_jsonb(page)-'level'-'room' order by level nulls last,room nulls last,case when room is null then classroom end nulls last,roll_number nulls last,student_code,id) from page),'[]'::jsonb),
    'classrooms',coalesce((select jsonb_agg(classroom order by level nulls last,room nulls last,classroom) from (select distinct classroom,level,room from students where classroom is not null and (p_level is null or level=p_level)) c),'[]'::jsonb),
    'levels',coalesce((select jsonb_agg(level order by level) from (select distinct level from students where level is not null) x),'[]'::jsonb)) into result;
  return result;
end;
$_$;


--
-- Name: admin_teacher_list(text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_teacher_list(p_search text DEFAULT ''::text, p_page integer DEFAULT 1) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb;
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'เฉพาะผู้ดูแลระบบเท่านั้นที่ดูรายชื่อคุณครูได้';
  end if;
  if p_search is null or length(p_search) > 150 or p_page is null or p_page not between 1 and 100000 then
    raise exception 'ตัวกรองไม่ถูกต้อง';
  end if;
  with filtered as (
    select id, full_name from public.profiles
    where public.profile_has_role(id, 'teacher')
      and (trim(p_search) = '' or position(lower(trim(p_search)) in lower(full_name)) > 0)
  ), paged as (
    select id, full_name from filtered order by full_name, id
    limit 50 offset (p_page - 1) * 50
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(to_jsonb(p) order by p.full_name,p.id) from paged p),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;


--
-- Name: admin_teacher_registry_list(text, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_teacher_registry_list(p_search text DEFAULT ''::text, p_page integer DEFAULT 1, p_subject_group text DEFAULT ''::text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare result jsonb;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_search is null or length(p_search)>150 or p_page is null or p_page not between 1 and 100000
    or p_subject_group is null or length(p_subject_group)>200 then raise exception 'ACCOUNT_INVALID'; end if;
  with filtered as (
    select p.id,p.full_name,p.name_prefix,p.first_name,p.last_name,p.username,p.account_revision,
      p.learning_subject_group,exists(select 1 from auth.users u where u.id=p.id) as has_auth
    from public.profiles p
    where public.profile_has_role(p.id,'teacher')
      and (position(lower(btrim(p_search)) in lower(p.full_name))>0
        or position(lower(btrim(p_search)) in coalesce(p.username,''))>0)
      and (btrim(p_subject_group)='' or btrim(p.learning_subject_group)=btrim(p_subject_group))
  ), paged as (
    select * from filtered order by full_name,id limit 50 offset (p_page-1)*50
  ) select jsonb_build_object('total',(select count(*) from filtered),
    'items',coalesce((select jsonb_agg(to_jsonb(p) order by full_name,id) from paged p),'[]'::jsonb)) into result;
  return result;
end;
$$;


--
-- Name: advance_grade(uuid, public.grade_status, text, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.advance_grade(p_id uuid, p_expected public.grade_status, p_assignment text DEFAULT NULL::text, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_final_grade text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r public.grade_records;
  target public.grade_status;
  actor public.app_role := public.my_role();
begin
  if not coalesce(public.site_is_open(), false) then
    raise exception 'ระบบปิดรับดำเนินการ';
  end if;
  select * into r from public.grade_records where id = p_id for update;
  if not found or r.status <> p_expected then
    raise exception 'ข้อมูลเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่';
  end if;
  if actor = 'student' and r.student_id = auth.uid() and r.status = 'pending' then
    target := 'requested';
  elsif actor = 'teacher' and r.teacher_id @> array[auth.uid()] and r.status = 'requested' then
    if p_assignment is null or length(trim(p_assignment)) not between 10 and 10000
      or p_due_at is null or p_due_at <= now() then
      raise exception 'กรุณากรอกงานและกำหนดส่งในอนาคต';
    end if;
    target := 'assigned';
    insert into public.grade_assignments(record_id, round_number, assignment, due_at)
    values(p_id, 1, trim(p_assignment), p_due_at);
  elsif actor = 'teacher' and r.teacher_id @> array[auth.uid()] and r.status = 'assigned' then
    target := 'submitted';
    update public.grade_assignments set received_at = now()
    where id = (
      select id from public.grade_assignments
      where record_id = p_id order by round_number desc limit 1
    );
  elsif actor = 'teacher' and r.teacher_id @> array[auth.uid()] and r.status = 'submitted' then
    if p_final_grade is null or p_final_grade not in
      ('0','ร','มผ','1','1.5','2','2.5','3','3.5','4','ผ') then
      raise exception 'กรุณาระบุผลการเรียนใหม่';
    end if;
    target := 'teacher_approved';
  elsif actor = 'academic' and r.status = 'teacher_approved' then
    target := 'completed';
  else
    raise exception 'ไม่มีสิทธิ์ดำเนินการ';
  end if;
  update public.grade_records set
    status = target,
    assignment = case when target = 'assigned' then trim(p_assignment) else assignment end,
    due_at = case when target = 'assigned' then p_due_at else due_at end,
    final_grade = case when target = 'teacher_approved' then p_final_grade else final_grade end,
    requested_at = case when target = 'requested' then now() else requested_at end,
    assigned_at = case when target = 'assigned' then now() else assigned_at end,
    submitted_at = case when target = 'submitted' then now() else submitted_at end,
    teacher_approved_at = case when target = 'teacher_approved' then now() else teacher_approved_at end,
    completed_at = case when target = 'completed' then now() else completed_at end
  where id = p_id;
  insert into public.audit_log(actor_id, record_id, action, from_status, to_status)
  values(auth.uid(), p_id, 'advance', r.status, target);
end;
$$;


--
-- Name: archive_completed_before_close(timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.archive_completed_before_close(p_closes_at timestamp with time zone) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  moved_ids uuid[];
  moved_count integer;
begin
  if p_closes_at is null or p_closes_at > clock_timestamp() then return 0; end if;
  lock table public.grade_records in share row exclusive mode;
  insert into public.school_period_closures(closes_at) values (p_closes_at)
    on conflict do nothing;
  if not found then return 0; end if;

  with copied as (
    insert into public.grade_record_history
    select g.*, clock_timestamp(), p_closes_at from public.grade_records g
    where g.status = 'completed'
    returning id
  ) select array_agg(id), count(*)::integer into moved_ids, moved_count from copied;

  update public.assignment_files set archived_record_id = record_id, record_id = null
    where record_id = any(moved_ids);
  update public.grade_assignments set archived_record_id = record_id, record_id = null
    where record_id = any(moved_ids);
  update public.audit_log set archived_record_id = record_id, record_id = null
    where record_id = any(moved_ids);
  insert into public.audit_log(archived_record_id, action)
    select unnest(moved_ids), 'archive_completed';
  delete from public.grade_records where id = any(moved_ids);

  insert into public.grade_reset_history(record_id, closes_at, student_id, teacher_id, record_snapshot)
    select g.id, p_closes_at, g.student_id, g.teacher_id, to_jsonb(g)
    from public.grade_records g;
  update public.assignment_files f set reset_history_id = h.id, record_id = null
    from public.grade_reset_history h
    where h.closes_at = p_closes_at and f.record_id = h.record_id;
  update public.grade_assignments a set reset_history_id = h.id, record_id = null
    from public.grade_reset_history h
    where h.closes_at = p_closes_at and a.record_id = h.record_id;
  insert into public.audit_log(record_id, action, from_status, to_status)
    select id, 'reset_at_period_close', status, 'pending'::public.grade_status
    from public.grade_records;
  update public.grade_records set
    status = 'pending', assignment = null, due_at = null,
    requested_at = null, assigned_at = null, submitted_at = null,
    teacher_approved_at = null, completed_at = null, final_grade = null;
  return moved_count;
end;
$$;


--
-- Name: archive_completed_grade_records(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.archive_completed_grade_records() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare closing timestamptz;
begin
  select closes_at into closing from public.site_schedule where id = 1 for update;
  return public.archive_completed_before_close(closing);
end;
$$;


--
-- Name: archive_on_schedule_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.archive_on_schedule_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.archive_completed_before_close(old.closes_at);
  perform public.archive_completed_before_close(new.closes_at);
  return new;
end;
$$;


--
-- Name: assign_grade(uuid, text, timestamp with time zone, jsonb, public.grade_status); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.assign_grade(p_id uuid, p_assignment text, p_due_at timestamp with time zone, p_files jsonb, p_expected public.grade_status) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r public.grade_records;
  item jsonb;
  task_id uuid;
  file_count integer;
begin
  if not coalesce(public.site_is_open(), false) then
    raise exception 'ระบบปิดรับดำเนินการ';
  end if;
  if public.my_role() is distinct from 'teacher' then
    raise exception 'ไม่มีสิทธิ์มอบหมายงาน';
  end if;
  select * into r from public.grade_records where id = p_id for update;
  if not found or not r.teacher_id @> array[auth.uid()]
    or r.status not in ('requested', 'assigned', 'submitted') then
    raise exception 'ไม่มีสิทธิ์ดำเนินการหรือข้อมูลเปลี่ยนแปลงแล้ว';
  end if;
  if r.status is distinct from p_expected then
    raise exception 'ข้อมูลเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่';
  end if;
  if p_assignment is null or length(trim(p_assignment)) not between 10 and 10000
    or p_due_at is null or p_due_at <= now() then
    raise exception 'กรุณากรอกงานและกำหนดส่งในอนาคต';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'ข้อมูลไฟล์แนบไม่ถูกต้อง';
  end if;
  file_count := jsonb_array_length(p_files);
  if r.status = 'assigned' then
    select id into task_id from public.grade_assignments
    where record_id = p_id order by round_number desc limit 1 for update;
    if task_id is null then raise exception 'ไม่พบภาระงานที่จะแก้ไข'; end if;
  end if;

  for item in select value from jsonb_array_elements(p_files) loop
    if item->>'storage_path' not like p_id::text || '/%'
      or length(item->>'original_name') not between 1 and 180
      or length(item->>'mime_type') not between 1 and 150
      or item->>'mime_type' not in (
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'image/jpeg','image/png','text/plain'
      )
      or coalesce((item->>'size_bytes')::bigint,0) <= 0 then
      raise exception 'ข้อมูลไฟล์แนบไม่ถูกต้อง';
    end if;
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'assignment-files' and name = item->>'storage_path'
        and (metadata->>'size')::bigint = (item->>'size_bytes')::bigint
        and metadata->>'mimetype' = item->>'mime_type'
    ) then raise exception 'ไม่พบไฟล์ที่อัปโหลด'; end if;
  end loop;

  if r.status = 'assigned' then
    update public.grade_assignments set assignment = trim(p_assignment), due_at = p_due_at
    where id = task_id;
    update public.grade_records set assignment = trim(p_assignment), due_at = p_due_at
    where id = p_id;
  else
    insert into public.grade_assignments(record_id, round_number, assignment, due_at)
    values(
      p_id,
      coalesce((select max(round_number) + 1 from public.grade_assignments where record_id = p_id), 1),
      trim(p_assignment), p_due_at
    ) returning id into task_id;
    update public.grade_records set
      status = 'assigned', assignment = trim(p_assignment), due_at = p_due_at,
      assigned_at = now(), submitted_at = null,
      final_grade = null, teacher_approved_at = null
    where id = p_id;
  end if;

  for item in select value from jsonb_array_elements(p_files) loop
    insert into public.assignment_files(
      record_id, assignment_id, storage_path, original_name, mime_type, size_bytes, uploaded_by
    ) values (
      p_id, task_id, item->>'storage_path', item->>'original_name',
      item->>'mime_type', (item->>'size_bytes')::bigint, auth.uid()
    );
  end loop;
  insert into public.audit_log(actor_id, record_id, action, from_status, to_status)
  values(
    auth.uid(), p_id,
    case when r.status = 'assigned' then 'edit_assignment:'
      when r.status = 'submitted' then 'assign_more:' else 'assign:' end || file_count,
    r.status, 'assigned'
  );
end;
$$;


--
-- Name: backfill_staff_identity(uuid, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backfill_staff_identity(p_id uuid, p_hash text, p_identity jsonb DEFAULT '{}'::jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'ACCOUNT_INVALID'; end if;
  perform 1 from public.profiles where id=p_id and role<>'student' for update;
  if not found then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if exists(select 1 from public.profiles where id=p_id and staff_citizen_hash is not null and staff_citizen_hash<>p_hash) then raise exception 'REGISTRY_AMBIGUOUS'; end if;
  update public.profiles set staff_citizen_hash=p_hash,
    name_prefix=coalesce(nullif(name_prefix,''),nullif(p_identity->>'name_prefix','')),
    first_name=coalesce(nullif(first_name,''),nullif(p_identity->>'first_name','')),
    last_name=coalesce(nullif(last_name,''),nullif(p_identity->>'last_name','')),
    citizen_id_encrypted=coalesce(citizen_id_encrypted,p_identity->>'citizen_id_encrypted')
    where id=p_id;
end;
$_$;


--
-- Name: bump_account_revision(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_account_revision() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin new.account_revision := old.account_revision + 1; return new; end;
$$;


--
-- Name: can_access_unlinked_assignment_upload(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_access_unlinked_assignment_upload(p_path text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  select coalesce(public.site_is_open(), false)
    and public.my_role() = 'teacher'
    and p_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f-]+\.[a-z0-9]+$'
    and exists (
      select 1 from public.grade_records g
      where g.id::text = split_part(p_path, '/', 1)
        and g.teacher_id @> array[auth.uid()]
    )
    and not exists (
      select 1 from public.assignment_files f where f.storage_path = p_path
    );
$_$;


--
-- Name: check_live_grade_people(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_live_grade_people() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_op='INSERT' or new.student_id is distinct from old.student_id then
    if not public.profile_has_role(new.student_id,'student') then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  end if;
  if tg_op='INSERT' or new.teacher_id is distinct from old.teacher_id then
    if exists(select 1 from unnest(new.teacher_id) t where not public.profile_has_role(t,'teacher')) then
      raise exception 'ACCOUNT_NOT_FOUND';
    end if;
  end if;
  return new;
end;
$$;


--
-- Name: claim_academic_registration(uuid, jsonb, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_academic_registration(p_actor uuid, p_row jsonb, p_token uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare target_id uuid; target public.profiles; reservation public.teacher_registration_claims; emails text[];
begin
  if p_actor is null or not public.profile_has_role(p_actor,'admin') or not exists(select 1 from auth.users where id=p_actor) then
    raise exception 'ACCOUNT_FORBIDDEN';
  end if;
  if p_token is null or jsonb_typeof(p_row) is distinct from 'object'
    or coalesce(p_row->>'hash','') !~ '^[a-f0-9]{64}$'
    or coalesce(p_row->>'citizen_id_encrypted','') !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$'
    or coalesce(length(trim(p_row->>'name_prefix')),0) not between 1 and 40
    or coalesce(length(trim(p_row->>'first_name')),0) not between 1 and 80
    or coalesce(length(trim(p_row->>'last_name')),0) not between 1 and 80 then raise exception 'ACCOUNT_INVALID'; end if;
  emails:=array(select jsonb_array_elements_text(p_row->'emails'));
  if cardinality(emails)<>3 or exists(select 1 from unnest(emails) e where e !~ '^[a-f0-9]{64}@login[.]mst-grs[.]internal$') then raise exception 'ACCOUNT_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_row->>'hash',0));
  target_id:=public.teacher_registry_target(p_row->>'hash',emails);
  if target_id is not null then
    select * into target from public.profiles where id=target_id for update;
    -- The citizen ID already identifies the acting Admin; their profile and Auth stay as they are.
    if target_id=p_actor then
      if not public.profile_has_role(target_id,'academic') then
        insert into public.profile_roles(profile_id,role) values(target_id,'academic');
        insert into public.audit_log(actor_id,action) values(p_actor,'academic_role_added:' || target_id::text);
      end if;
      return jsonb_build_object('id',target_id,'token',p_token,'pending',false,'existing',true);
    end if;
    if not public.profile_has_role(target_id,'academic') or public.profile_has_role(target_id,'admin') then raise exception 'REGISTRATION_EXISTS'; end if;
    if public.registry_normalize_name(target.first_name) is distinct from public.registry_normalize_name(p_row->>'first_name')
      or public.registry_normalize_name(target.last_name) is distinct from public.registry_normalize_name(p_row->>'last_name') then raise exception 'REGISTRATION_DENIED'; end if;
    if exists(select 1 from public.staff_auth_resets where profile_id=target_id and stage<>'complete') then raise exception 'REGISTRY_BUSY'; end if;
    select * into reservation from public.teacher_registration_claims where profile_id=target_id;
    if found then return jsonb_build_object('id',target_id,'token',reservation.token,'pending',true); end if;
  end if;
  if exists(select 1 from auth.users where id=target_id or email=any(emails)) then raise exception 'REGISTRATION_EXISTS'; end if;
  if target_id is null then
    target_id:=(p_row->>'id')::uuid;
    if target_id is null then raise exception 'ACCOUNT_INVALID'; end if;
    insert into public.profiles(id,role,full_name,name_prefix,first_name,last_name,staff_citizen_hash,citizen_id_encrypted)
      values(target_id,'academic',trim(p_row->>'name_prefix') || trim(p_row->>'first_name') || ' ' || trim(p_row->>'last_name'),
        trim(p_row->>'name_prefix'),trim(p_row->>'first_name'),trim(p_row->>'last_name'),p_row->>'hash',p_row->>'citizen_id_encrypted');
    insert into public.audit_log(actor_id,action) values(p_actor,'academic_created:' || target_id::text);
  end if;
  insert into public.teacher_registration_claims(profile_id,token) values(target_id,p_token);
  return jsonb_build_object('id',target_id,'token',p_token,'pending',false);
end;
$_$;


--
-- Name: claim_staff_auth_delete(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_staff_auth_delete(p_id uuid, p_token uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.profiles where id=p_id for update;
  if jsonb_array_length(public.owned_staff_files(p_id))>0 then raise exception 'REGISTRY_STORAGE'; end if;
  update public.staff_auth_resets set stage='deleting' where profile_id=p_id and token=p_token and stage='files';
  return found;
end;
$$;


--
-- Name: claim_teacher_registration(text, text, text, uuid, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_teacher_registration(p_hash text, p_first text, p_last text, p_token uuid, p_emails text[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare teacher public.profiles; existing public.teacher_registration_claims;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_token is null then raise exception 'ACCOUNT_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_hash,0));
  select * into teacher from public.profiles where staff_citizen_hash=p_hash for update;
  if not found or not public.profile_has_role(teacher.id,'teacher') or public.profile_has_role(teacher.id,'admin') then raise exception 'REGISTRATION_DENIED'; end if;
  if public.registry_normalize_name(teacher.first_name) is distinct from public.registry_normalize_name(p_first)
    or public.registry_normalize_name(teacher.last_name) is distinct from public.registry_normalize_name(p_last) then raise exception 'REGISTRATION_DENIED'; end if;
  select * into existing from public.teacher_registration_claims where profile_id=teacher.id;
  if found then return jsonb_build_object('id',teacher.id,'token',existing.token,'pending',true); end if;
  if exists(select 1 from auth.users where id=teacher.id or email=any(p_emails)) then raise exception 'REGISTRATION_EXISTS'; end if;
  insert into public.teacher_registration_claims(profile_id,token) values(teacher.id,p_token);
  return jsonb_build_object('id',teacher.id,'token',p_token,'pending',false);
end;
$_$;


--
-- Name: consume_login_attempt(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.consume_login_attempt(p_bucket text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare n integer;
begin
 if p_bucket !~ '^[a-f0-9]{64}$' then return false; end if;
 delete from public.login_attempts where window_start < now()-interval '1 day';
 insert into public.login_attempts(bucket,window_start,attempts) values(p_bucket,now(),1)
 on conflict(bucket) do update set attempts=case when login_attempts.window_start<now()-interval '15 minutes' then 1 else login_attempts.attempts+1 end,
 window_start=case when login_attempts.window_start<now()-interval '15 minutes' then now() else login_attempts.window_start end returning attempts into n;
 return n<=10;
end $_$;


--
-- Name: consume_teacher_registration(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.consume_teacher_registration(p_identity_bucket text, p_source_bucket text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare identity_count integer; source_count integer;
begin
  if p_identity_bucket is null or p_source_bucket is null
    or p_identity_bucket !~ '^[a-f0-9]{64}$' or p_source_bucket !~ '^[a-f0-9]{64}$'
    or p_identity_bucket = p_source_bucket then return false; end if;
  delete from public.login_attempts where window_start < now()-interval '1 day';
  insert into public.login_attempts(bucket,window_start,attempts) values(p_source_bucket,now(),1)
  on conflict(bucket) do update set attempts=case when login_attempts.window_start<now()-interval '15 minutes' then 1 else login_attempts.attempts+1 end,
    window_start=case when login_attempts.window_start<now()-interval '15 minutes' then now() else login_attempts.window_start end returning attempts into source_count;
  insert into public.login_attempts(bucket,window_start,attempts) values(p_identity_bucket,now(),1)
  on conflict(bucket) do update set attempts=case when login_attempts.window_start<now()-interval '15 minutes' then 1 else login_attempts.attempts+1 end,
    window_start=case when login_attempts.window_start<now()-interval '15 minutes' then now() else login_attempts.window_start end returning attempts into identity_count;
  return identity_count<=5 and source_count<=60;
end;
$_$;


--
-- Name: correct_final_grade(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.correct_final_grade(p_id uuid, p_expected text, p_new text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r public.grade_records;
  correction public.grade_corrections;
  actor_name text;
begin
  if not coalesce(public.site_is_open(), false) then
    raise exception 'ระบบปิดรับดำเนินการ';
  end if;
  if public.my_role() is distinct from 'teacher' then
    raise exception 'ไม่มีสิทธิ์แก้ไขผลการเรียน';
  end if;
  if p_new is null or p_new not in
    ('0','ร','มผ','1','1.5','2','2.5','3','3.5','4','ผ') then
    raise exception 'กรุณาระบุผลการเรียนใหม่ที่ถูกต้อง';
  end if;
  select * into r from public.grade_records where id = p_id for update;
  if not found or not r.teacher_id @> array[auth.uid()] then
    raise exception 'ไม่มีสิทธิ์แก้ไขรายการนี้หรือรายการเข้าประวัติแล้ว';
  end if;
  if r.status = 'completed' then
    raise exception 'ฝ่ายวัดผลอนุมัติแล้ว ไม่สามารถแก้ไขผลการเรียนได้';
  end if;
  if r.status <> 'teacher_approved' then
    raise exception 'แก้ไขผลการเรียนได้เฉพาะรายการที่รอฝ่ายวัดผลอนุมัติ';
  end if;
  if r.final_grade is distinct from p_expected then
    raise exception 'ผลการเรียนเปลี่ยนแปลงแล้ว กรุณาโหลดหน้าใหม่';
  end if;
  if r.final_grade = p_new then
    raise exception 'กรุณาเลือกผลการเรียนที่ต่างจากเดิม';
  end if;
  select full_name into actor_name from public.profiles where id = auth.uid();
  update public.grade_records set final_grade = p_new where id = p_id;
  insert into public.grade_corrections(
    record_id, student_id, teacher_id, previous_grade, new_grade, changed_by, changed_by_name
  ) values (
    p_id, r.student_id, r.teacher_id, r.final_grade, p_new, auth.uid(), actor_name
  ) returning * into correction;
  insert into public.audit_log(actor_id, record_id, action, from_status, to_status)
  values (auth.uid(), p_id, 'correct_final_grade', r.status, r.status);
  return to_jsonb(correction);
end;
$$;


--
-- Name: delete_push_subscription(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_push_subscription(p_endpoint text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.live_profile_session() then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  delete from public.push_subscriptions where user_id=auth.uid() and endpoint=p_endpoint;
end;
$$;


--
-- Name: finish_staff_auth_reset(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finish_staff_auth_reset(p_id uuid, p_token uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare operation public.staff_auth_resets; revision integer;
begin
  perform 1 from public.profiles where id=p_id for update;
  select * into operation from public.staff_auth_resets where profile_id=p_id and token=p_token for update;
  if not found or operation.stage not in ('deleting','complete') then raise exception 'REGISTRY_BUSY'; end if;
  if exists(select 1 from auth.users where id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  if operation.stage='deleting' then
    perform set_config('app.staff_reset_token',p_token::text,true);
    update public.profiles set auth_generation=auth_generation+1 where id=p_id;
    update public.staff_auth_resets set stage='complete' where profile_id=p_id;
    insert into public.audit_log(actor_id,action) values(null,'staff_auth_reset:' || p_id::text || ':actor:' || operation.actor_id::text);
  end if;
  select account_revision into revision from public.profiles where id=p_id;
  return jsonb_build_object('success',true,'has_auth',false,'account_revision',revision);
end;
$$;


--
-- Name: finish_teacher_registration(uuid, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finish_teacher_registration(p_id uuid, p_token uuid, p_success boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.profiles where id=p_id for update;
  if not exists(select 1 from public.teacher_registration_claims where profile_id=p_id and token=p_token) then raise exception 'REGISTRY_BUSY'; end if;
  if p_success is distinct from exists(select 1 from auth.users where id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  delete from public.teacher_registration_claims where profile_id=p_id and token=p_token;
  if p_success then
    update public.profiles set auth_generation=auth_generation+1 where id=p_id;
    insert into public.audit_log(actor_id,action) values(p_id,'teacher_registered');
  end if;
end;
$$;


--
-- Name: forget_unused_profile_identity(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.forget_unused_profile_identity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  begin
    delete from public.profile_identities where id=old.id;
  exception when foreign_key_violation then null;
  end;
  return old;
end;
$$;


--
-- Name: guard_staff_reset(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_staff_reset() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target uuid; active_token uuid;
begin
  if tg_table_name='profiles' then target:=old.id;
  elsif tg_op='DELETE' then target:=old.profile_id;
  else target:=new.profile_id; end if;
  perform 1 from public.profiles where id=target for update;
  select token into active_token from public.staff_auth_resets where profile_id=target and stage<>'complete';
  if active_token is not null and active_token::text is distinct from current_setting('app.staff_reset_token',true) then
    raise exception 'REGISTRY_BUSY';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;


--
-- Name: import_grades(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_grades(p_rows jsonb) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select public.import_grades_overwrite(p_rows);
$$;


--
-- Name: import_grades_overwrite(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_grades_overwrite(p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  item jsonb;
  teacher_value jsonb;
  sid uuid;
  registered_student_name text;
  tid uuid;
  teacher_ids uuid[];
  teacher_names text[];
  teacher_name text;
  matches integer;
  inserted integer := 0;
  updated integer := 0;
  skipped integer := 0;
  affected integer;
  previous public.grade_records;
  saved_id uuid;
  snapshot_id uuid;
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'ไม่มีสิทธิ์นำเข้าข้อมูล';
  end if;
  -- Admins may import at any time, including outside the open/close window.
  -- Keep the same lock order as period closing: schedule first, then records.
  perform 1 from public.site_schedule where id = 1 for share;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'นำเข้าได้ครั้งละ 1–2,000 รายการ';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'นำเข้าได้ครั้งละ 1–2,000 รายการ';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) r
    group by r->>'student_code', r->>'course_code',
      (r->>'academic_year')::integer, (r->>'semester')::integer
    having count(*) > 1
  ) then
    raise exception 'รายการนักเรียน/วิชา/ปี/ภาคเรียนซ้ำในไฟล์';
  end if;
  -- Serialize with imports, approvals and archiving so counts reflect the writes.
  lock table public.grade_records in share row exclusive mode;
  for item in select value from jsonb_array_elements(p_rows) loop
    if length(item->>'course_code') not between 1 and 40
      or length(item->>'course_name') not between 1 and 200
      or length(item->>'classroom') not between 1 and 40
      or length(item->>'student_name') not between 1 and 150 then
      raise exception 'รูปแบบข้อมูลไม่ถูกต้อง';
    end if;
    if jsonb_typeof(item->'teacher_name') is distinct from 'array' then
      raise exception 'ข้อมูลครูผู้สอนไม่ถูกต้อง';
    end if;
    if jsonb_array_length(item->'teacher_name') not between 1 and 20 then
      raise exception 'ข้อมูลครูผู้สอนไม่ถูกต้อง';
    end if;
    select id, full_name into sid, registered_student_name from public.profiles
    where role = 'student' and student_code = item->>'student_code';
    if sid is null then
      raise exception 'ไม่พบบัญชีนักเรียนเลขประจำตัว %', item->>'student_code';
    end if;

    teacher_ids := array[]::uuid[];
    teacher_names := array[]::text[];
    for teacher_value in select value from jsonb_array_elements(item->'teacher_name') loop
      if jsonb_typeof(teacher_value) is distinct from 'string' then
        raise exception 'ข้อมูลครูผู้สอนไม่ถูกต้อง';
      end if;
      teacher_name := trim(teacher_value #>> '{}');
      if teacher_name ~ '^-[[:space:]]*ครูที่ปรึกษาชุมนุม[[:space:]]*-$' then
        raise exception 'กรุณาระบุชื่อครูจริงแทน -ครูที่ปรึกษาชุมนุม -';
      end if;
      if length(teacher_name) not between 1 and 150
        or teacher_name = any(teacher_names) then
        raise exception 'ชื่อครูผู้สอนไม่ถูกต้องหรือซ้ำกัน: %', teacher_name;
      end if;
      select count(*), (array_agg(id))[1] into matches, tid from public.profiles
      where public.profile_has_role(id, 'teacher') and full_name = teacher_name;
      if matches <> 1 then
        raise exception 'ชื่อครูไม่พบหรือซ้ำ: % กรุณาตรวจสอบบัญชี', teacher_name;
      end if;
      teacher_names := array_append(teacher_names, teacher_name);
      teacher_ids := array_append(teacher_ids, tid);
    end loop;

    select * into previous from public.grade_records
    where student_code = item->>'student_code' and course_code = item->>'course_code'
      and academic_year = (item->>'academic_year')::integer
      and semester = (item->>'semester')::integer;
    insert into public.grade_records(
      course_code,course_name,credits,classroom,teacher_name,student_code,
      student_name,roll_number,academic_year,semester,original_grade,student_id,teacher_id
    ) values (
      item->>'course_code',item->>'course_name',(item->>'credits')::numeric,
      item->>'classroom',teacher_names,item->>'student_code',registered_student_name,
      (item->>'roll_number')::integer,(item->>'academic_year')::integer,
      (item->>'semester')::integer,item->>'original_grade',sid,teacher_ids
    ) on conflict(student_code,course_code,academic_year,semester) do update set
      course_name = excluded.course_name,
      credits = excluded.credits,
      classroom = excluded.classroom,
      teacher_name = excluded.teacher_name,
      student_name = excluded.student_name,
      roll_number = excluded.roll_number,
      original_grade = excluded.original_grade,
      student_id = excluded.student_id,
      teacher_id = excluded.teacher_id,
      status = 'pending',
      assignment = null,
      due_at = null,
      requested_at = null,
      assigned_at = null,
      submitted_at = null,
      teacher_approved_at = null,
      completed_at = null,
      final_grade = null
    returning id into saved_id;
    get diagnostics affected = row_count;
    if affected = 0 then
      skipped := skipped + 1;
    elsif previous.id is null then
      inserted := inserted + 1;
    else
      updated := updated + 1;
      insert into public.grade_reset_history(
        record_id,student_id,teacher_id,record_snapshot,reset_reason,reset_by
      ) values (
        previous.id,previous.student_id,previous.teacher_id,to_jsonb(previous),
        'import_overwrite',auth.uid()
      ) returning id into snapshot_id;
      update public.assignment_files set reset_history_id = snapshot_id, record_id = null
        where record_id = saved_id;
      update public.grade_assignments set reset_history_id = snapshot_id, record_id = null
        where record_id = saved_id;
      insert into public.audit_log(actor_id,record_id,action,from_status,to_status)
      values(auth.uid(),saved_id,'import_overwrite',previous.status,'pending');
    end if;
  end loop;
  insert into public.audit_log(actor_id,action)
  values(auth.uid(),'import:' || inserted || ':updated:' || updated || ':skipped:' || skipped);
  return jsonb_build_object('inserted',inserted,'updated',updated,'skipped',skipped);
end;
$_$;


--
-- Name: live_profile_session(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.live_profile_session() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.live_profile_session_before_reset() and not exists(
    select 1 from public.staff_auth_resets where profile_id=auth.uid() and stage<>'complete');
$$;


--
-- Name: live_profile_session_before_reset(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.live_profile_session_before_reset() RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare generation integer; session_claim text := auth.jwt()->>'session_id';
begin
  select p.auth_generation into generation from public.profiles p
    join auth.users u on u.id=p.id where p.id=auth.uid();
  if not found then return false; end if;
  if session_claim is null or session_claim='' then return generation=0; end if;
  if session_claim !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return false; end if;
  return exists(select 1 from auth.sessions where id=session_claim::uuid and user_id=auth.uid());
end;
$_$;


--
-- Name: manager_dashboard_stats(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_dashboard_stats() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  result jsonb;
begin
  if public.my_role() is null
     or public.my_role()::text not in ('manager', 'academic') then
    raise exception 'ไม่มีสิทธิ์ดูสถิติผู้บริหาร' using errcode = '42501';
  end if;

  with record_counts as (
    select
      count(*)::bigint as total_records,
      count(*) filter (where status <> 'completed')::bigint as incomplete_records,
      count(*) filter (where status = 'completed')::bigint as completed_records,
      count(*) filter (where status = 'pending')::bigint as pending_records,
      count(*) filter (where status = 'requested')::bigint as requested_records,
      count(*) filter (where status = 'assigned')::bigint as assigned_records,
      count(*) filter (where status = 'submitted')::bigint as submitted_records,
      count(*) filter (where status = 'teacher_approved')::bigint as teacher_approved_records
    from public.grade_records
  ), latest_class as (
    select distinct on (student_id)
      student_id,
      substring(classroom from 'ม[.][[:space:]]*([1-6])([[:space:]]*/|$)')::integer as level
    from public.grade_records
    order by student_id, academic_year desc, semester desc, created_at desc, id desc
  ), student_completion as (
    select student_id, bool_and(status = 'completed') as all_completed,
      count(*) filter (where status <> 'completed') as incomplete_records
    from public.grade_records
    group by student_id
  ), student_counts as (
    select c.student_id, c.level, s.all_completed
    from latest_class c
    join student_completion s using (student_id)
  ), class_counts as (
    select
      level,
      count(*) filter (where all_completed)::bigint as completed_students,
      count(*) filter (where not all_completed)::bigint as incomplete_students
    from student_counts
    where level between 1 and 6
    group by level
  )
  select jsonb_build_object(
    'total_records', r.total_records,
    'incomplete_records', r.incomplete_records,
    'completed_records', r.completed_records,
    'outstanding_by_status', jsonb_build_object(
      'pending', r.pending_records,
      'requested', r.requested_records,
      'assigned', r.assigned_records,
      'submitted', r.submitted_records,
      'teacher_approved', r.teacher_approved_records
    ),
    'total_students', (select count(*) from student_counts),
    'completed_students', (select count(*) from student_counts where all_completed),
    'incomplete_students', (select count(*) from student_counts where not all_completed),
    'students_by_remaining_records', (
      select jsonb_build_object(
        'one', count(*) filter (where incomplete_records = 1),
        'two_to_three', count(*) filter (where incomplete_records between 2 and 3),
        'four_to_five', count(*) filter (where incomplete_records between 4 and 5),
        'more_than_five', count(*) filter (where incomplete_records > 5)
      ) from student_completion
    ),
    'unclassified_students', (select count(*) from student_counts where level is null),
    'by_level', (
      select jsonb_agg(
        jsonb_build_object(
          'level', levels.level,
          'completed_students', coalesce(c.completed_students, 0),
          'incomplete_students', coalesce(c.incomplete_students, 0)
        ) order by levels.level
      )
      from generate_series(1, 6) as levels(level)
      left join class_counts c on c.level = levels.level
    )
  ) into result
  from record_counts r;

  return result;
end;
$_$;


--
-- Name: manager_dashboard_stats_term(boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_dashboard_stats_term(p_all_terms boolean) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  result jsonb;
begin
  if public.my_role() is distinct from 'manager' then
    raise exception 'ไม่มีสิทธิ์ดูสถิติผู้บริหาร' using errcode = '42501';
  end if;

  with record_counts as (
    select
      count(*)::bigint as total_records,
      count(*) filter (where status <> 'completed')::bigint as incomplete_records,
      count(*) filter (where status = 'completed')::bigint as completed_records,
      count(*) filter (where status = 'pending')::bigint as pending_records,
      count(*) filter (where status = 'requested')::bigint as requested_records,
      count(*) filter (where status = 'assigned')::bigint as assigned_records,
      count(*) filter (where status = 'submitted')::bigint as submitted_records,
      count(*) filter (where status = 'teacher_approved')::bigint as teacher_approved_records
    from public.manager_term_records(p_all_terms)
  ), latest_class as (
    select distinct on (student_id)
      student_id,
      substring(classroom from 'ม[.][[:space:]]*([1-6])([[:space:]]*/|$)')::integer as level
    from public.manager_term_records(p_all_terms)
    order by student_id, academic_year desc, semester desc, created_at desc, id desc
  ), student_completion as (
    select student_id, bool_and(status = 'completed') as all_completed
    from public.manager_term_records(p_all_terms)
    group by student_id
  ), student_counts as (
    select c.student_id, c.level, s.all_completed
    from latest_class c
    join student_completion s using (student_id)
  ), class_counts as (
    select
      level,
      count(*) filter (where all_completed)::bigint as completed_students,
      count(*) filter (where not all_completed)::bigint as incomplete_students
    from student_counts
    where level between 1 and 6
    group by level
  )
  select jsonb_build_object(
    'total_records', r.total_records,
    'incomplete_records', r.incomplete_records,
    'completed_records', r.completed_records,
    'outstanding_by_status', jsonb_build_object(
      'pending', r.pending_records,
      'requested', r.requested_records,
      'assigned', r.assigned_records,
      'submitted', r.submitted_records,
      'teacher_approved', r.teacher_approved_records
    ),
    'total_students', (select count(*) from student_counts),
    'completed_students', (select count(*) from student_counts where all_completed),
    'incomplete_students', (select count(*) from student_counts where not all_completed),
    'unclassified_students', (select count(*) from student_counts where level is null),
    'by_level', (
      select jsonb_agg(
        jsonb_build_object(
          'level', levels.level,
          'completed_students', coalesce(c.completed_students, 0),
          'incomplete_students', coalesce(c.incomplete_students, 0)
        ) order by levels.level
      )
      from generate_series(1, 6) as levels(level)
      left join class_counts c on c.level = levels.level
    )
  ) into result
  from record_counts r;

  return result;
end;
$_$;


--
-- Name: manager_student_courses(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_student_courses(p_student_code text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  result jsonb;
begin
  if public.my_role() is null
     or public.my_role()::text not in ('manager', 'academic') then
    raise exception 'ไม่มีสิทธิ์ดูรายละเอียดนักเรียน' using errcode = '42501';
  end if;

  if p_student_code is null or length(trim(p_student_code)) not between 1 and 40 then
    raise exception 'รหัสนักเรียนไม่ถูกต้อง' using errcode = '22023';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'academic_year', g.academic_year,
        'semester', g.semester,
        'course_code', g.course_code,
        'course_name', g.course_name,
        'credits', g.credits,
        'teacher_name', g.teacher_name,
        'original_grade', g.original_grade,
        'status', g.status
      )
      order by (g.status = 'completed'), g.academic_year desc,
        g.semester desc, g.course_code, g.id
    ),
    '[]'::jsonb
  ) into result
  from public.grade_records g
  where g.student_code = trim(p_student_code);

  return result;
end;
$$;


--
-- Name: manager_student_courses_term(text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_student_courses_term(p_student_code text, p_all_terms boolean) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  result jsonb;
begin
  if public.my_role() is distinct from 'manager' then
    raise exception 'ไม่มีสิทธิ์ดูรายละเอียดนักเรียน' using errcode = '42501';
  end if;

  if p_student_code is null or length(trim(p_student_code)) not between 1 and 40 then
    raise exception 'รหัสนักเรียนไม่ถูกต้อง' using errcode = '22023';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'academic_year', g.academic_year,
        'semester', g.semester,
        'course_code', g.course_code,
        'course_name', g.course_name,
        'credits', g.credits,
        'teacher_name', g.teacher_name,
        'original_grade', g.original_grade,
        'status', g.status
      )
      order by (g.status = 'completed'), g.academic_year desc,
        g.semester desc, g.course_code, g.id
    ),
    '[]'::jsonb
  ) into result
  from public.manager_term_records(p_all_terms) g
  where g.student_code = trim(p_student_code);

  return result;
end;
$$;


--
-- Name: manager_student_list(boolean, text, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_student_list(p_completed boolean, p_query text DEFAULT ''::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  result jsonb;
  search_text text := trim(coalesce(p_query, ''));
begin
  if public.my_role() is distinct from 'manager' then
    raise exception 'ไม่มีสิทธิ์ดูรายชื่อนักเรียน' using errcode = '42501';
  end if;
  if p_completed is null or p_limit is null or p_limit not between 1 and 50
     or p_offset is null or p_offset not between 0 and 1000000
     or length(search_text) > 80 then
    raise exception 'ข้อมูลค้นหาไม่ถูกต้อง' using errcode = '22023';
  end if;

  with student_counts as (
    select student_id,
      count(*)::bigint as total_records,
      count(*) filter (where status <> 'completed')::bigint as incomplete_records,
      count(*) filter (where status = 'completed')::bigint as completed_records
    from public.grade_records
    group by student_id
  ), latest_record as (
    select distinct on (student_id)
      student_id, student_code, student_name, classroom, roll_number,
      academic_year, semester
    from public.grade_records
    order by student_id, academic_year desc, semester desc, created_at desc, id desc
  ), filtered as (
    select l.student_id, l.student_code, l.student_name, l.classroom,
      l.roll_number, l.academic_year, l.semester,
      c.total_records, c.incomplete_records, c.completed_records
    from latest_record l
    join student_counts c using (student_id)
    where (c.incomplete_records = 0) = p_completed
      and (
        search_text = ''
        or position(lower(search_text) in lower(l.student_code)) > 0
        or position(lower(search_text) in lower(l.student_name)) > 0
        or position(lower(search_text) in lower(l.classroom)) > 0
      )
  ), page_rows as (
    select * from filtered
    order by student_code, student_id
    limit p_limit offset p_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_code', p.student_code,
        'student_name', p.student_name,
        'classroom', p.classroom,
        'roll_number', p.roll_number,
        'academic_year', p.academic_year,
        'semester', p.semester,
        'total_records', p.total_records,
        'incomplete_records', p.incomplete_records,
        'completed_records', p.completed_records
      ) order by p.student_code, p.student_id)
      from page_rows p
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;


--
-- Name: manager_student_list_filtered(boolean, text, integer, integer, integer, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_student_list_filtered(p_completed boolean, p_query text, p_limit integer, p_offset integer, p_level integer, p_academic_year integer, p_semester integer) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  result jsonb;
  search_term text := trim(coalesce(p_query, ''));
begin
  if public.my_role() is null
     or public.my_role()::text not in ('manager', 'academic') then
    raise exception 'ไม่มีสิทธิ์ดูรายชื่อนักเรียน' using errcode = '42501';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 100
     or p_offset is null or p_offset < 0
     or (p_level is not null and p_level not between 1 and 6)
     or (p_academic_year is not null and p_academic_year not between 2500 and 2700)
     or (p_semester is not null and p_semester not between 1 and 3) then
    raise exception 'ข้อมูลตัวกรองหรือการแบ่งหน้าไม่ถูกต้อง' using errcode = '22023';
  end if;

  with latest as (
    select distinct on (student_id)
      student_id,
      student_code,
      student_name,
      classroom,
      roll_number,
      academic_year,
      semester
    from public.grade_records
    order by
      student_id,
      academic_year desc,
      semester desc,
      created_at desc,
      id desc
  ), record_counts as (
    select
      student_id,
      count(*)::bigint as total_records,
      count(*) filter (where status <> 'completed')::bigint as incomplete_records,
      count(*) filter (where status = 'completed')::bigint as completed_records
    from public.grade_records
    group by student_id
  ), students as (
    select
      latest.student_code,
      latest.student_name,
      latest.classroom,
      latest.roll_number,
      latest.academic_year,
      latest.semester,
      record_counts.total_records,
      record_counts.incomplete_records,
      record_counts.completed_records
    from latest
    join record_counts using (student_id)
    where
      case
        when p_completed then record_counts.incomplete_records = 0
        else record_counts.incomplete_records > 0
      end
      and (
        search_term = ''
        or latest.student_code ilike '%' || search_term || '%'
        or latest.student_name ilike '%' || search_term || '%'
        or latest.classroom ilike '%' || search_term || '%'
      )
      and (
        p_level is null
        or latest.classroom ~ ('^ม[.]?[[:space:]]*' || p_level || '([[:space:]]*/|$)')
      )
      and (p_academic_year is null or latest.academic_year = p_academic_year)
      and (p_semester is null or latest.semester = p_semester)
  ), page as (
    select *
    from students
    order by student_code, student_name
    limit p_limit offset p_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from students),
    'years', coalesce(
      (select jsonb_agg(academic_year order by academic_year desc)
       from (select distinct academic_year from latest) available_years),
      '[]'::jsonb
    ),
    'items', coalesce(
      (select jsonb_agg(to_jsonb(page) order by student_code, student_name) from page),
      '[]'::jsonb
    )
  ) into result;

  return result;
end;
$_$;


--
-- Name: manager_student_list_filtered_term(boolean, text, integer, integer, integer, integer, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_student_list_filtered_term(p_completed boolean, p_query text, p_limit integer, p_offset integer, p_level integer, p_academic_year integer, p_semester integer, p_all_terms boolean) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  result jsonb;
  search_term text := trim(coalesce(p_query, ''));
begin
  if public.my_role() is distinct from 'manager' then
    raise exception 'ไม่มีสิทธิ์ดูรายชื่อนักเรียน' using errcode = '42501';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 100
     or p_offset is null or p_offset < 0
     or (p_level is not null and p_level not between 1 and 6)
     or (p_academic_year is not null and p_academic_year not between 2500 and 2700)
     or (p_semester is not null and p_semester not between 1 and 3) then
    raise exception 'ข้อมูลตัวกรองหรือการแบ่งหน้าไม่ถูกต้อง' using errcode = '22023';
  end if;

  with latest as (
    select distinct on (student_id)
      student_id,
      student_code,
      student_name,
      classroom,
      roll_number,
      academic_year,
      semester
    from public.manager_term_records(p_all_terms)
    order by
      student_id,
      academic_year desc,
      semester desc,
      created_at desc,
      id desc
  ), record_counts as (
    select
      student_id,
      count(*)::bigint as total_records,
      count(*) filter (where status <> 'completed')::bigint as incomplete_records,
      count(*) filter (where status = 'completed')::bigint as completed_records
    from public.manager_term_records(p_all_terms)
    group by student_id
  ), students as (
    select
      latest.student_code,
      latest.student_name,
      latest.classroom,
      latest.roll_number,
      latest.academic_year,
      latest.semester,
      record_counts.total_records,
      record_counts.incomplete_records,
      record_counts.completed_records
    from latest
    join record_counts using (student_id)
    where
      case
        when p_completed then record_counts.incomplete_records = 0
        else record_counts.incomplete_records > 0
      end
      and (
        search_term = ''
        or latest.student_code ilike '%' || search_term || '%'
        or latest.student_name ilike '%' || search_term || '%'
        or latest.classroom ilike '%' || search_term || '%'
      )
      and (
        p_level is null
        or latest.classroom ~ ('^ม[.]?[[:space:]]*' || p_level || '([[:space:]]*/|$)')
      )
      and (p_academic_year is null or latest.academic_year = p_academic_year)
      and (p_semester is null or latest.semester = p_semester)
  ), page as (
    select *
    from students
    order by student_code, student_name
    limit p_limit offset p_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from students),
    'years', coalesce(
      (select jsonb_agg(academic_year order by academic_year desc)
       from (select distinct academic_year from latest) available_years),
      '[]'::jsonb
    ),
    'items', coalesce(
      (select jsonb_agg(to_jsonb(page) order by student_code, student_name) from page),
      '[]'::jsonb
    )
  ) into result;

  return result;
end;
$_$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: grade_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grade_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    course_code text NOT NULL,
    course_name text NOT NULL,
    credits numeric(4,2) NOT NULL,
    classroom text NOT NULL,
    teacher_name text[] NOT NULL,
    student_code text NOT NULL,
    student_name text NOT NULL,
    roll_number integer NOT NULL,
    academic_year integer NOT NULL,
    semester integer NOT NULL,
    original_grade text NOT NULL,
    student_id uuid NOT NULL,
    teacher_id uuid[] NOT NULL,
    status public.grade_status DEFAULT 'pending'::public.grade_status NOT NULL,
    assignment text,
    due_at timestamp with time zone,
    requested_at timestamp with time zone,
    assigned_at timestamp with time zone,
    submitted_at timestamp with time zone,
    teacher_approved_at timestamp with time zone,
    completed_at timestamp with time zone,
    final_grade text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_academic_year integer,
    completed_semester integer,
    CONSTRAINT completion_term_valid CHECK ((((completed_academic_year IS NULL) AND (completed_semester IS NULL)) OR ((status = 'completed'::public.grade_status) AND (completed_academic_year IS NOT NULL) AND (completed_semester IS NOT NULL) AND ((completed_academic_year >= 2500) AND (completed_academic_year <= 2700)) AND ((completed_semester >= 1) AND (completed_semester <= 3))))),
    CONSTRAINT grade_records_academic_year_check CHECK (((academic_year >= 2500) AND (academic_year <= 2700))),
    CONSTRAINT grade_records_check CHECK (((status = 'completed'::public.grade_status) = (completed_at IS NOT NULL))),
    CONSTRAINT grade_records_check1 CHECK (((status <> ALL (ARRAY['teacher_approved'::public.grade_status, 'completed'::public.grade_status])) OR (final_grade IS NOT NULL))),
    CONSTRAINT grade_records_credits_check CHECK (((credits >= (0)::numeric) AND (credits <= (20)::numeric))),
    CONSTRAINT grade_records_final_grade_check CHECK ((final_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มผ'::text, '1'::text, '1.5'::text, '2'::text, '2.5'::text, '3'::text, '3.5'::text, '4'::text, 'ผ'::text]))),
    CONSTRAINT grade_records_original_grade_check CHECK ((original_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มส'::text, 'มผ'::text]))),
    CONSTRAINT grade_records_roll_number_check CHECK (((roll_number >= 1) AND (roll_number <= 999))),
    CONSTRAINT grade_records_semester_check CHECK ((semester = ANY (ARRAY[1, 2, 3]))),
    CONSTRAINT grade_records_teachers_valid CHECK ((((cardinality(teacher_id) >= 1) AND (cardinality(teacher_id) <= 20)) AND (cardinality(teacher_name) = cardinality(teacher_id)) AND (array_position(teacher_id, NULL::uuid) IS NULL) AND (array_position(teacher_name, NULL::text) IS NULL)))
);


--
-- Name: manager_term_records(boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.manager_term_records(p_all_terms boolean) RETURNS SETOF public.grade_records
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select g.* from public.grade_records g cross join public.site_schedule s
  where s.id = 1 and public.my_role() = 'manager' and (
    p_all_terms or s.current_academic_year is null or
    (g.status = 'completed' and g.completed_academic_year = s.current_academic_year
      and g.completed_semester = s.current_semester) or
    (g.status <> 'completed' and (g.academic_year, g.semester) <= (s.current_academic_year, s.current_semester))
  );
$$;


--
-- Name: my_role(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_role() RETURNS public.app_role
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare session_claim text := auth.jwt()->>'session_id'; selected_role public.app_role;
begin
  if not public.live_profile_session() then return null; end if;
  if session_claim is null or session_claim='' then
    select role into selected_role from public.profiles where id=auth.uid(); return selected_role;
  end if;
  if session_claim !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return null; end if;
  select r.role into selected_role from public.login_role_sessions r join auth.sessions s on s.id=r.session_id
    where r.session_id=session_claim::uuid and r.user_id=auth.uid() and s.user_id=auth.uid()
      and public.profile_has_role(r.user_id,r.role);
  return selected_role;
end;
$_$;


--
-- Name: owned_staff_files(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.owned_staff_files(p_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare predicate text:='false'; result jsonb;
begin
  if exists(select 1 from pg_attribute where attrelid='storage.objects'::regclass and attname='owner_id' and not attisdropped) then
    predicate:=predicate || ' or o.owner_id=$1::text';
  end if;
  if exists(select 1 from pg_attribute where attrelid='storage.objects'::regclass and attname='owner' and not attisdropped) then
    predicate:=predicate || ' or o.owner=$1::uuid';
  end if;
  execute 'select coalesce(jsonb_agg(item),''[]''::jsonb) from (
    select jsonb_build_object(''bucket'',o.bucket_id,''name'',o.name,''metadata'',to_jsonb(o)->''metadata'',
      ''version'',to_jsonb(o)->>''version'') item from storage.objects o where ' || predicate ||
    ' order by o.bucket_id,o.name limit 20) files' into result using p_id;
  return result;
end;
$_$;


--
-- Name: prepare_teacher_reset_identity(uuid, uuid, integer, text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prepare_teacher_reset_identity(p_actor uuid, p_id uuid, p_expected_revision integer, p_ciphertext text, p_hash text, p_names jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.profiles; revision integer;
begin
  if p_actor is null or not public.profile_has_role(p_actor,'admin')
    or not exists(select 1 from auth.users where id=p_actor) then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_actor=p_id then raise exception 'ACCOUNT_PROTECTED'; end if;
  select * into target from public.profiles where id=p_id for update;
  if not found or not (public.profile_has_role(p_id,'teacher') or public.profile_has_role(p_id,'academic')) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if p_expected_revision is null or target.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  if target.citizen_id_encrypted is null or p_ciphertext is distinct from target.citizen_id_encrypted then raise exception 'REGISTRY_IDENTITY_MISSING'; end if;
  if target.staff_citizen_hash is not null then raise exception 'ACCOUNT_CHANGED'; end if;
  if nullif(btrim(p_names->>'first_name'),'') is null or nullif(btrim(p_names->>'last_name'),'') is null then raise exception 'ACCOUNT_INVALID'; end if;
  perform public.backfill_staff_identity(p_id,p_hash,p_names);
  select account_revision into revision from public.profiles where id=p_id;
  return revision;
end;
$$;


--
-- Name: prevent_assigned_teacher_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_assigned_teacher_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists(select 1 from public.grade_records where status<>'completed'
    and (student_id=old.id or teacher_id @> array[old.id])) then raise exception 'ACCOUNT_OUTSTANDING'; end if;
  return old;
end;
$$;


--
-- Name: preview_teacher_registry(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.preview_teacher_registry(p_actor uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item jsonb; target uuid; result jsonb := '[]';
begin
  if not public.profile_has_role(p_actor,'admin') or not exists(select 1 from auth.users where id=p_actor) then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'ACCOUNT_INVALID'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    target := public.teacher_registry_target(item->>'hash',array(select jsonb_array_elements_text(item->'emails')));
    result := result || jsonb_build_array(jsonb_build_object('id',target,'expected_revision',
      (select account_revision from public.profiles where id=target)));
  end loop;
  return result;
end;
$$;


--
-- Name: profile_has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_has_role(p_user_id uuid, p_role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.profiles p where p.id = p_user_id and (
      p.role = p_role or (
        p.role in ('teacher','academic','admin') and exists (
          select 1 from public.profile_roles r
          where r.profile_id = p.id and r.role = p_role
        )
      )
    )
  );
$$;


--
-- Name: register_teacher_profile(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.register_teacher_profile(p_id uuid, p_profile jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
begin
  if p_id is null or jsonb_typeof(p_profile) is distinct from 'object'
    or coalesce(length(p_profile->>'name_prefix'),0) not between 1 and 40
    or coalesce(length(p_profile->>'first_name'),0) not between 1 and 80
    or coalesce(length(p_profile->>'last_name'),0) not between 1 and 80
    or coalesce(p_profile->>'citizen_id_encrypted','') !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$' then
    raise exception 'ข้อมูลสมัครสมาชิกไม่ถูกต้อง';
  end if;
  insert into public.profiles(id,role,full_name,name_prefix,first_name,last_name,citizen_id_encrypted)
  values(p_id,'teacher',(p_profile->>'name_prefix') || (p_profile->>'first_name') || ' ' || (p_profile->>'last_name'),
    p_profile->>'name_prefix',p_profile->>'first_name',p_profile->>'last_name',p_profile->>'citizen_id_encrypted');
  insert into public.audit_log(actor_id,action) values(p_id,'teacher_registered');
end;
$_$;


--
-- Name: registry_normalize_name(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registry_normalize_name(p_name text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$ select trim(regexp_replace(p_name,'[[:space:]]+',' ','g')) $$;


--
-- Name: remember_profile_identity(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remember_profile_identity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.profile_identities(id,full_name) values(new.id,new.full_name)
    on conflict(id) do update set full_name=excluded.full_name;
  return new;
end;
$$;


--
-- Name: reset_teacher_registry(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reset_teacher_registry(p_id uuid, p_expected_revision integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare teacher public.profiles; actor uuid:=auth.uid();
begin
  if actor is null or public.my_role() is distinct from 'admin' then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if p_id is null or p_expected_revision is null or p_expected_revision<0 then raise exception 'ACCOUNT_INVALID'; end if;
  if actor=p_id then raise exception 'ACCOUNT_PROTECTED'; end if;
  perform 1 from public.site_schedule where id=1 for share;
  lock table storage.objects in share row exclusive mode;
  select * into teacher from public.profiles where id=p_id for update;
  if not found or not public.profile_has_role(p_id,'teacher') then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if public.profile_has_role(p_id,'admin') then raise exception 'ACCOUNT_PROTECTED'; end if;
  if teacher.account_revision<>p_expected_revision then raise exception 'ACCOUNT_CHANGED'; end if;
  if exists(select 1 from public.teacher_registration_claims where profile_id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  if exists(select 1 from storage.objects o where to_jsonb(o)->>'owner_id'=p_id::text or to_jsonb(o)->>'owner'=p_id::text) then raise exception 'REGISTRY_STORAGE'; end if;
  if teacher.staff_citizen_hash is null then raise exception 'REGISTRY_IDENTITY_MISSING'; end if;
  if not exists(select 1 from auth.users where id=p_id) then return jsonb_build_object('deleted',true,'retained',true,'account_revision',(select account_revision from public.profiles where id=p_id)); end if;
  delete from auth.sessions where user_id=p_id;
  delete from public.push_subscriptions where user_id=p_id;
  delete from auth.users where id=p_id;
  update public.profiles set auth_generation=auth_generation+1 where id=p_id;
  insert into public.audit_log(actor_id,action) values(actor,'teacher_account_reset:' || p_id::text);
  return jsonb_build_object('deleted',true,'retained',true,'account_revision',(select account_revision from public.profiles where id=p_id));
end;
$$;


--
-- Name: resolve_staff_login(text[], public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_staff_login(p_emails text[], p_role public.app_role) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare matches integer; result text;
begin
  if p_role is null or p_role not in ('teacher','academic','admin')
    or p_emails is null or cardinality(p_emails) <> 3
    or array_position(p_emails,null) is not null
    or exists (select 1 from unnest(p_emails) e where e !~ '^[a-f0-9]{64}@login[.]mst-grs[.]internal$') then
    return null;
  end if;
  select count(*), min(u.email) into matches, result
    from auth.users u
    where u.email = any(p_emails) and public.profile_has_role(u.id,p_role);
  -- Never guess which account to use when existing separate accounts conflict.
  if matches <> 1 then return null; end if;
  return result;
end;
$_$;


--
-- Name: retry_staff_auth_reset(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.retry_staff_auth_reset(p_id uuid, p_token uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.profiles where id=p_id for update;
  if not exists(select 1 from auth.users where id=p_id) then raise exception 'REGISTRY_BUSY'; end if;
  update public.staff_auth_resets set stage='files' where profile_id=p_id and token=p_token and stage='deleting';
  if not found then raise exception 'REGISTRY_BUSY'; end if;
end;
$$;


--
-- Name: rls_auto_enable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


--
-- Name: save_teacher_registry(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_teacher_registry(p_actor uuid, p_row jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare target uuid; teacher public.profiles; display_name text; existed boolean; group_name text;
begin
  if not public.profile_has_role(p_actor,'admin') or not exists(select 1 from auth.users where id=p_actor) then raise exception 'ACCOUNT_FORBIDDEN'; end if;
  if jsonb_typeof(p_row) is distinct from 'object' or coalesce(p_row->>'hash','') !~ '^[a-f0-9]{64}$'
    or coalesce(p_row->>'citizen_id_encrypted','') !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$'
    or coalesce(length(trim(p_row->>'name_prefix')),0) not between 1 and 40
    or coalesce(length(trim(p_row->>'first_name')),0) not between 1 and 80
    or coalesce(length(trim(p_row->>'last_name')),0) not between 1 and 80
    or coalesce(length(trim(p_row->>'learning_subject_group')),0) not between 1 and 200
    or p_row->>'id' is null then raise exception 'ACCOUNT_INVALID'; end if;
  -- Shared order with edits/reset: schedule -> grades -> identity -> profile.
  perform 1 from public.site_schedule where id=1 for share;
  lock table public.grade_records in share row exclusive mode;
  perform pg_advisory_xact_lock(hashtextextended(p_row->>'hash',0));
  target := public.teacher_registry_target(p_row->>'hash',array(select jsonb_array_elements_text(p_row->'emails')));
  existed := target is not null;
  if existed then
    select * into teacher from public.profiles where id=target for update;
    if public.profile_has_role(target,'admin') and target<>p_actor then raise exception 'ACCOUNT_PROTECTED'; end if;
    if target is distinct from (p_row->>'id')::uuid or p_row->>'expected_revision' is null
      or teacher.account_revision is distinct from (p_row->>'expected_revision')::integer then raise exception 'ACCOUNT_CHANGED'; end if;
    if exists(select 1 from public.teacher_registration_claims where profile_id=target) then raise exception 'REGISTRY_BUSY'; end if;
    if teacher.staff_citizen_hash is not null and teacher.staff_citizen_hash<>p_row->>'hash' then raise exception 'REGISTRY_AMBIGUOUS'; end if;
  else
    if p_row->>'expected_revision' is not null then raise exception 'ACCOUNT_CHANGED'; end if;
    target := (p_row->>'id')::uuid;
  end if;
  display_name := trim(p_row->>'name_prefix') || trim(p_row->>'first_name') || ' ' || trim(p_row->>'last_name');
  if length(display_name)>150 then raise exception 'ACCOUNT_INVALID'; end if;
  group_name := trim(p_row->>'learning_subject_group');
  if existed then
    update public.profiles set full_name=display_name,name_prefix=trim(p_row->>'name_prefix'),
      first_name=trim(p_row->>'first_name'),last_name=trim(p_row->>'last_name'),learning_subject_group=group_name,
      staff_citizen_hash=p_row->>'hash',citizen_id_encrypted=p_row->>'citizen_id_encrypted' where id=target;
    if not public.profile_has_role(target,'teacher') then
      insert into public.profile_roles(profile_id,role) values(target,'teacher');
    end if;
    update public.grade_records g set teacher_name=(select array_agg(
      case when t.id=target then display_name else g.teacher_name[t.ord::integer] end order by t.ord)
      from unnest(g.teacher_id) with ordinality t(id,ord)) where g.teacher_id @> array[target];
  else
    insert into public.profiles(id,role,full_name,name_prefix,first_name,last_name,learning_subject_group,staff_citizen_hash,citizen_id_encrypted)
      values(target,'teacher',display_name,trim(p_row->>'name_prefix'),trim(p_row->>'first_name'),trim(p_row->>'last_name'),group_name,p_row->>'hash',p_row->>'citizen_id_encrypted');
  end if;
  insert into public.audit_log(actor_id,action) values(p_actor,'teacher_registry_saved:' || target::text);
  return jsonb_build_object('id',target,'status',case when existed then 'updated' else 'created' end);
end;
$_$;


--
-- Name: set_staff_roles(uuid, public.app_role[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_staff_roles(p_profile_id uuid, p_roles public.app_role[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare original_role public.app_role;
begin
  select role into original_role from public.profiles where id = p_profile_id for update;
  if original_role is null or original_role not in ('teacher','academic','admin')
    or p_roles is null or cardinality(p_roles) not between 1 and 3
    or array_position(p_roles, null) is not null
    or not p_roles <@ array['teacher','academic','admin']::public.app_role[]
    or not original_role = any(p_roles) then
    raise exception 'Invalid staff roles; keep the original account role';
  end if;
  delete from public.profile_roles where profile_id = p_profile_id;
  insert into public.profile_roles(profile_id,role)
    select p_profile_id, r from (select distinct unnest(p_roles) r) roles
    where r <> original_role;
  insert into public.audit_log(actor_id,action)
    values(auth.uid(),'staff_roles_updated:' || p_profile_id::text || ':' || array_to_string(p_roles,','));
end;
$$;


--
-- Name: site_is_open(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.site_is_open() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$ select coalesce(now()>=opens_at and now()<closes_at,false) from public.site_schedule where id=1 $$;


--
-- Name: skip_archived_grade_import(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.skip_archived_grade_import() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (
    select 1 from public.grade_record_history h
    where (h.student_code, h.course_code, h.academic_year, h.semester) =
      (new.student_code, new.course_code, new.academic_year, new.semester)
  ) then return null; end if;
  return new;
end;
$$;


--
-- Name: staff_identity_exists(text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.staff_identity_exists(p_emails text[]) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists(select 1 from auth.users where email = any(p_emails));
$$;


--
-- Name: staff_reset_files(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.staff_reset_files(p_id uuid, p_token uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists(select 1 from public.staff_auth_resets where profile_id=p_id and token=p_token and stage='files') then raise exception 'REGISTRY_BUSY'; end if;
  return public.owned_staff_files(p_id);
end;
$$;


--
-- Name: student_import_control(text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.student_import_control(p_operation text, p_import_id uuid DEFAULT NULL::uuid, p_batch_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.student_import_runs;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบเท่านั้นที่ควบคุมการนำเข้าได้'; end if;
  if p_operation = 'start' then
    insert into public.student_import_runs(owner_id) values(auth.uid()) returning * into r;
  else
    select * into r from public.student_import_runs where id=p_import_id and owner_id=auth.uid() for update;
    if not found then raise exception 'ไม่พบรอบนำเข้าหรือไม่มีสิทธิ์'; end if;
    if r.expires_at <= clock_timestamp() and r.status='active' then r.status := 'cancelled'; end if;
    case p_operation
      when 'cancel' then
        if r.status='active' then r.status := 'cancelled'; end if;
      when 'claim' then
        if p_batch_id is null then raise exception 'ไม่พบรหัสชุดนำเข้า'; end if;
        if r.status='active' then
          if r.active_batch_id is not null then raise exception 'มีชุดนำเข้าที่กำลังทำงานอยู่'; end if;
          r.active_batch_id := p_batch_id;
        end if;
      when 'check' then
        if p_batch_id is null or r.active_batch_id is distinct from p_batch_id then raise exception 'ชุดนำเข้าไม่ตรงกัน'; end if;
      when 'release' then
        if p_batch_id is null or r.active_batch_id is distinct from p_batch_id then raise exception 'ชุดนำเข้าไม่ตรงกัน'; end if;
        r.active_batch_id := null;
      when 'finish' then
        if r.active_batch_id is not null then raise exception 'กำลังรอชุดนำเข้าจบ'; end if;
        if r.status='active' then r.status := 'finished'; end if;
      else raise exception 'คำสั่งควบคุมไม่ถูกต้อง';
    end case;
    update public.student_import_runs set status=r.status, active_batch_id=r.active_batch_id where id=r.id;
  end if;
  return jsonb_build_object('importId',r.id,'status',r.status,'canContinue',r.status='active');
end;
$$;


--
-- Name: teacher_registry_target(text, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.teacher_registry_target(p_hash text, p_emails text[]) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare ids uuid[];
begin
  select array_agg(distinct p.id) into ids from public.profiles p
    left join auth.users u on u.id=p.id
    where p.staff_citizen_hash=p_hash or u.email=any(p_emails);
  if coalesce(array_length(ids,1),0)>1 then raise exception 'REGISTRY_AMBIGUOUS'; end if;
  if ids[1] is not null and not (public.profile_has_role(ids[1],'teacher') or public.profile_has_role(ids[1],'academic') or public.profile_has_role(ids[1],'admin')) then
    raise exception 'REGISTRY_AMBIGUOUS';
  end if;
  return ids[1];
end;
$$;


--
-- Name: update_schedule(timestamp with time zone, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_schedule(p_opens_at timestamp with time zone, p_closes_at timestamp with time zone, p_notice text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  opening timestamptz;
  closing timestamptz;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'ไม่มีสิทธิ์ดำเนินการ'; end if;
  if p_opens_at is null or p_closes_at is null or not isfinite(p_opens_at) or not isfinite(p_closes_at)
    or p_notice is null or length(p_notice)>1000 then raise exception 'ช่วงวันที่ไม่ถูกต้อง'; end if;
  opening := (p_opens_at at time zone 'Asia/Bangkok')::date::timestamp at time zone 'Asia/Bangkok';
  closing := (((p_closes_at - interval '1 microsecond') at time zone 'Asia/Bangkok')::date + 1)::timestamp at time zone 'Asia/Bangkok';
  if closing <= opening then raise exception 'ช่วงวันที่ไม่ถูกต้อง'; end if;
  update public.site_schedule set opens_at=opening,closes_at=closing,notice=p_notice where id=1;
  insert into public.audit_log(actor_id,action) values(auth.uid(),'schedule_updated');
end $$;


--
-- Name: update_schedule_and_term(timestamp with time zone, timestamp with time zone, text, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_schedule_and_term(p_opens_at timestamp with time zone, p_closes_at timestamp with time zone, p_notice text, p_academic_year integer, p_semester integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.my_role() is distinct from 'academic' then raise exception 'ไม่มีสิทธิ์ดำเนินการ'; end if;
  if p_academic_year is null or p_academic_year not between 2500 and 2700
    or p_semester is null or p_semester not between 1 and 3 then
    raise exception 'ปีการศึกษาหรือภาคเรียนไม่ถูกต้อง';
  end if;
  perform public.update_schedule(p_opens_at, p_closes_at, p_notice);
  update public.site_schedule set current_academic_year = p_academic_year,
    current_semester = p_semester where id = 1;
  insert into public.audit_log(actor_id, action)
    values(auth.uid(), 'current_term:' || p_academic_year || '/' || p_semester);
end;
$$;


--
-- Name: upsert_push_subscription(text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.upsert_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text DEFAULT ''::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.my_role() is distinct from 'teacher' then
    raise exception 'เฉพาะครูเท่านั้นที่เปิดรับการแจ้งเตือนได้';
  end if;
  if length(p_endpoint) not between 20 and 2048
    or p_endpoint not like 'https://%'
    or length(p_p256dh) not between 20 and 512
    or length(p_auth) not between 8 and 256
    or length(coalesce(p_user_agent, '')) > 512 then
    raise exception 'ข้อมูลการแจ้งเตือนไม่ถูกต้อง';
  end if;

  insert into public.push_subscriptions(
    user_id, endpoint, p256dh, auth, user_agent
  ) values (
    auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_user_agent, '')
  )
  on conflict(endpoint) do update set
    user_id=excluded.user_id,
    p256dh=excluded.p256dh,
    auth=excluded.auth,
    user_agent=excluded.user_agent,
    updated_at=now();
end $$;


--
-- Name: admin_deleted_grade_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_deleted_grade_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    original_record_id uuid NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_by uuid,
    record_snapshot jsonb NOT NULL,
    reset_history_snapshot jsonb DEFAULT '[]'::jsonb NOT NULL,
    corrections_snapshot jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT admin_deleted_grade_records_corrections_snapshot_check CHECK ((jsonb_typeof(corrections_snapshot) = 'array'::text)),
    CONSTRAINT admin_deleted_grade_records_record_snapshot_check CHECK ((jsonb_typeof(record_snapshot) = 'object'::text)),
    CONSTRAINT admin_deleted_grade_records_reset_history_snapshot_check CHECK ((jsonb_typeof(reset_history_snapshot) = 'array'::text))
);


--
-- Name: assignment_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignment_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    record_id uuid,
    storage_path text NOT NULL,
    original_name text NOT NULL,
    mime_type text NOT NULL,
    size_bytes bigint NOT NULL,
    uploaded_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    assignment_id uuid NOT NULL,
    archived_record_id uuid,
    reset_history_id uuid,
    deleted_record_id uuid,
    CONSTRAINT assignment_files_mime_type_check CHECK (((length(mime_type) >= 1) AND (length(mime_type) <= 150))),
    CONSTRAINT assignment_files_original_name_check CHECK (((length(original_name) >= 1) AND (length(original_name) <= 180))),
    CONSTRAINT assignment_files_size_bytes_check CHECK ((size_bytes > 0)),
    CONSTRAINT assignment_files_storage_path_check CHECK ((((length(storage_path) >= 38) AND (length(storage_path) <= 300)) AND (storage_path !~~ '%..%'::text))),
    CONSTRAINT file_one_parent CHECK ((num_nonnulls(record_id, archived_record_id, reset_history_id, deleted_record_id) = 1))
);


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    actor_id uuid,
    record_id uuid,
    action text NOT NULL,
    from_status public.grade_status,
    to_status public.grade_status,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_record_id uuid,
    deleted_actor_id uuid,
    deleted_actor_name text,
    deleted_record_id uuid,
    CONSTRAINT audit_one_parent CHECK ((num_nonnulls(record_id, archived_record_id, deleted_record_id) <= 1))
);


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: grade_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grade_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    record_id uuid,
    round_number integer NOT NULL,
    assignment text NOT NULL,
    due_at timestamp with time zone NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    received_at timestamp with time zone,
    archived_record_id uuid,
    reset_history_id uuid,
    deleted_record_id uuid,
    CONSTRAINT assignment_one_parent CHECK ((num_nonnulls(record_id, archived_record_id, reset_history_id, deleted_record_id) = 1)),
    CONSTRAINT grade_assignments_assignment_check CHECK (((length(TRIM(BOTH FROM assignment)) >= 10) AND (length(TRIM(BOTH FROM assignment)) <= 10000))),
    CONSTRAINT grade_assignments_round_number_check CHECK ((round_number > 0))
);


--
-- Name: grade_corrections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grade_corrections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    record_id uuid NOT NULL,
    student_id uuid NOT NULL,
    teacher_id uuid[] NOT NULL,
    previous_grade text NOT NULL,
    new_grade text NOT NULL,
    changed_by uuid NOT NULL,
    changed_by_name text NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT grade_corrections_check CHECK ((previous_grade <> new_grade)),
    CONSTRAINT grade_corrections_new_grade_check CHECK ((new_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มผ'::text, '1'::text, '1.5'::text, '2'::text, '2.5'::text, '3'::text, '3.5'::text, '4'::text, 'ผ'::text]))),
    CONSTRAINT grade_corrections_previous_grade_check CHECK ((previous_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มผ'::text, '1'::text, '1.5'::text, '2'::text, '2.5'::text, '3'::text, '3.5'::text, '4'::text, 'ผ'::text])))
);


--
-- Name: grade_record_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grade_record_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    course_code text NOT NULL,
    course_name text NOT NULL,
    credits numeric(4,2) NOT NULL,
    classroom text NOT NULL,
    teacher_name text[] NOT NULL,
    student_code text NOT NULL,
    student_name text NOT NULL,
    roll_number integer NOT NULL,
    academic_year integer NOT NULL,
    semester integer NOT NULL,
    original_grade text NOT NULL,
    student_id uuid NOT NULL,
    teacher_id uuid[] NOT NULL,
    status public.grade_status DEFAULT 'pending'::public.grade_status NOT NULL,
    assignment text,
    due_at timestamp with time zone,
    requested_at timestamp with time zone,
    assigned_at timestamp with time zone,
    submitted_at timestamp with time zone,
    teacher_approved_at timestamp with time zone,
    completed_at timestamp with time zone,
    final_grade text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_academic_year integer,
    completed_semester integer,
    archived_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_closes_at timestamp with time zone NOT NULL,
    CONSTRAINT completion_term_valid CHECK ((((completed_academic_year IS NULL) AND (completed_semester IS NULL)) OR ((status = 'completed'::public.grade_status) AND (completed_academic_year IS NOT NULL) AND (completed_semester IS NOT NULL) AND ((completed_academic_year >= 2500) AND (completed_academic_year <= 2700)) AND ((completed_semester >= 1) AND (completed_semester <= 3))))),
    CONSTRAINT grade_record_history_final_grade_check CHECK ((final_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มผ'::text, '1'::text, '1.5'::text, '2'::text, '2.5'::text, '3'::text, '3.5'::text, '4'::text, 'ผ'::text]))),
    CONSTRAINT grade_records_academic_year_check CHECK (((academic_year >= 2500) AND (academic_year <= 2700))),
    CONSTRAINT grade_records_check CHECK (((status = 'completed'::public.grade_status) = (completed_at IS NOT NULL))),
    CONSTRAINT grade_records_check1 CHECK (((status <> ALL (ARRAY['teacher_approved'::public.grade_status, 'completed'::public.grade_status])) OR (final_grade IS NOT NULL))),
    CONSTRAINT grade_records_credits_check CHECK (((credits >= (0)::numeric) AND (credits <= (20)::numeric))),
    CONSTRAINT grade_records_original_grade_check CHECK ((original_grade = ANY (ARRAY['0'::text, 'ร'::text, 'มส'::text, 'มผ'::text]))),
    CONSTRAINT grade_records_roll_number_check CHECK (((roll_number >= 1) AND (roll_number <= 999))),
    CONSTRAINT grade_records_semester_check CHECK ((semester = ANY (ARRAY[1, 2, 3]))),
    CONSTRAINT grade_records_teachers_valid CHECK ((((cardinality(teacher_id) >= 1) AND (cardinality(teacher_id) <= 20)) AND (cardinality(teacher_name) = cardinality(teacher_id)) AND (array_position(teacher_id, NULL::uuid) IS NULL) AND (array_position(teacher_name, NULL::text) IS NULL))),
    CONSTRAINT history_completed_only CHECK ((status = 'completed'::public.grade_status))
);


--
-- Name: grade_reset_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grade_reset_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    record_id uuid NOT NULL,
    closes_at timestamp with time zone,
    student_id uuid NOT NULL,
    teacher_id uuid[] NOT NULL,
    record_snapshot jsonb NOT NULL,
    reset_at timestamp with time zone DEFAULT now() NOT NULL,
    reset_reason text DEFAULT 'period_close'::text NOT NULL,
    reset_by uuid,
    CONSTRAINT reset_history_reason CHECK ((((reset_reason = 'period_close'::text) AND (closes_at IS NOT NULL)) OR ((reset_reason = 'import_overwrite'::text) AND (closes_at IS NULL))))
);


--
-- Name: login_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.login_attempts (
    bucket text NOT NULL,
    window_start timestamp with time zone NOT NULL,
    attempts integer NOT NULL
);


--
-- Name: login_role_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.login_role_sessions (
    session_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: profile_identities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_identities (
    id uuid NOT NULL,
    full_name text NOT NULL
);


--
-- Name: profile_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_roles (
    profile_id uuid NOT NULL,
    role public.app_role NOT NULL,
    CONSTRAINT profile_roles_role_check CHECK ((role = ANY (ARRAY['teacher'::public.app_role, 'academic'::public.app_role, 'admin'::public.app_role])))
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    role public.app_role NOT NULL,
    full_name text NOT NULL,
    student_code text,
    classroom text,
    name_prefix text,
    first_name text,
    last_name text,
    roll_number integer,
    citizen_id_encrypted text,
    username text,
    account_revision integer DEFAULT 0 NOT NULL,
    student_status text DEFAULT 'active'::text NOT NULL,
    student_status_year integer,
    student_status_changed_at timestamp with time zone,
    learning_subject_group text,
    staff_citizen_hash text,
    auth_generation integer DEFAULT 0 NOT NULL,
    CONSTRAINT profile_username_format CHECK (((username IS NULL) OR ((role = 'manager'::public.app_role) AND (username ~ '^[a-z][a-z0-9_.-]{2,39}$'::text)))),
    CONSTRAINT profiles_citizen_id_encrypted_check CHECK ((citizen_id_encrypted ~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$'::text)),
    CONSTRAINT profiles_first_name_check CHECK (((length(first_name) >= 1) AND (length(first_name) <= 80))),
    CONSTRAINT profiles_full_name_check CHECK (((length(full_name) >= 1) AND (length(full_name) <= 150))),
    CONSTRAINT profiles_last_name_check CHECK (((length(last_name) >= 1) AND (length(last_name) <= 80))),
    CONSTRAINT profiles_learning_subject_group_check CHECK ((length(learning_subject_group) <= 200)),
    CONSTRAINT profiles_name_prefix_check CHECK (((length(name_prefix) >= 1) AND (length(name_prefix) <= 40))),
    CONSTRAINT profiles_roll_number_check CHECK (((roll_number >= 1) AND (roll_number <= 999))),
    CONSTRAINT profiles_staff_citizen_hash_check CHECK ((staff_citizen_hash ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT profiles_student_code_check CHECK (
CASE
    WHEN (role = 'student'::public.app_role) THEN (student_code IS NOT NULL)
    ELSE (student_code IS NULL)
END),
    CONSTRAINT profiles_student_status_check CHECK ((student_status = ANY (ARRAY['active'::text, 'graduated'::text, 'transferred'::text, 'not_graduated'::text]))),
    CONSTRAINT student_status_year_valid CHECK ((((student_status = 'active'::text) AND (student_status_year IS NULL)) OR ((role = 'student'::public.app_role) AND (student_status <> 'active'::text) AND ((student_status_year >= 2500) AND (student_status_year <= 2800)) AND (student_status_year IS NOT NULL))))
);


--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT push_subscriptions_auth_check CHECK (((length(auth) >= 8) AND (length(auth) <= 256))),
    CONSTRAINT push_subscriptions_endpoint_check CHECK (((length(endpoint) >= 20) AND (length(endpoint) <= 2048))),
    CONSTRAINT push_subscriptions_p256dh_check CHECK (((length(p256dh) >= 20) AND (length(p256dh) <= 512))),
    CONSTRAINT push_subscriptions_user_agent_check CHECK ((length(user_agent) <= 512))
);


--
-- Name: school_period_closures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.school_period_closures (
    closes_at timestamp with time zone NOT NULL,
    processed_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: site_schedule; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.site_schedule (
    id integer NOT NULL,
    opens_at timestamp with time zone,
    closes_at timestamp with time zone,
    notice text DEFAULT 'กรุณาติดต่อฝ่ายวิชาการหากต้องการความช่วยเหลือ'::text NOT NULL,
    CONSTRAINT site_schedule_check CHECK ((((opens_at IS NULL) AND (closes_at IS NULL)) OR ((opens_at IS NOT NULL) AND (closes_at IS NOT NULL) AND (closes_at > opens_at)))),
    CONSTRAINT site_schedule_id_check CHECK ((id = 1))
);


--
-- Name: staff_auth_resets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_auth_resets (
    profile_id uuid NOT NULL,
    token uuid NOT NULL,
    actor_id uuid NOT NULL,
    stage text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT staff_auth_resets_stage_check CHECK ((stage = ANY (ARRAY['files'::text, 'deleting'::text, 'complete'::text])))
);


--
-- Name: student_import_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_import_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    active_batch_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '24:00:00'::interval) NOT NULL,
    CONSTRAINT student_import_runs_status_check CHECK ((status = ANY (ARRAY['active'::text, 'cancelled'::text, 'finished'::text])))
);


--
-- Name: teacher_registration_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teacher_registration_claims (
    profile_id uuid NOT NULL,
    token uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: admin_deleted_grade_records admin_deleted_grade_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_deleted_grade_records
    ADD CONSTRAINT admin_deleted_grade_records_pkey PRIMARY KEY (id);


--
-- Name: grade_assignments archived_assignment_round; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT archived_assignment_round UNIQUE (archived_record_id, round_number);


--
-- Name: assignment_files assignment_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_pkey PRIMARY KEY (id);


--
-- Name: assignment_files assignment_files_storage_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_storage_path_key UNIQUE (storage_path);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: grade_assignments deleted_assignment_round; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT deleted_assignment_round UNIQUE (deleted_record_id, round_number);


--
-- Name: grade_assignments grade_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_pkey PRIMARY KEY (id);


--
-- Name: grade_assignments grade_assignments_record_id_round_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_record_id_round_number_key UNIQUE (record_id, round_number);


--
-- Name: grade_corrections grade_corrections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_corrections
    ADD CONSTRAINT grade_corrections_pkey PRIMARY KEY (id);


--
-- Name: grade_record_history grade_record_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_record_history
    ADD CONSTRAINT grade_record_history_pkey PRIMARY KEY (id);


--
-- Name: grade_record_history grade_record_history_student_code_course_code_academic_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_record_history
    ADD CONSTRAINT grade_record_history_student_code_course_code_academic_year_key UNIQUE (student_code, course_code, academic_year, semester);


--
-- Name: grade_records grade_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_records
    ADD CONSTRAINT grade_records_pkey PRIMARY KEY (id);


--
-- Name: grade_records grade_records_student_code_course_code_academic_year_semest_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_records
    ADD CONSTRAINT grade_records_student_code_course_code_academic_year_semest_key UNIQUE (student_code, course_code, academic_year, semester);


--
-- Name: grade_reset_history grade_reset_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_reset_history
    ADD CONSTRAINT grade_reset_history_pkey PRIMARY KEY (id);


--
-- Name: grade_reset_history grade_reset_history_record_id_closes_at_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_reset_history
    ADD CONSTRAINT grade_reset_history_record_id_closes_at_key UNIQUE (record_id, closes_at);


--
-- Name: login_attempts login_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_attempts
    ADD CONSTRAINT login_attempts_pkey PRIMARY KEY (bucket);


--
-- Name: login_role_sessions login_role_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_role_sessions
    ADD CONSTRAINT login_role_sessions_pkey PRIMARY KEY (session_id);


--
-- Name: profile_identities profile_identities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_identities
    ADD CONSTRAINT profile_identities_pkey PRIMARY KEY (id);


--
-- Name: profile_roles profile_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_roles
    ADD CONSTRAINT profile_roles_pkey PRIMARY KEY (profile_id, role);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_student_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_student_code_key UNIQUE (student_code);


--
-- Name: push_subscriptions push_subscriptions_endpoint_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);


--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: grade_assignments reset_assignment_round; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT reset_assignment_round UNIQUE (reset_history_id, round_number);


--
-- Name: school_period_closures school_period_closures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.school_period_closures
    ADD CONSTRAINT school_period_closures_pkey PRIMARY KEY (closes_at);


--
-- Name: site_schedule site_schedule_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.site_schedule
    ADD CONSTRAINT site_schedule_pkey PRIMARY KEY (id);


--
-- Name: staff_auth_resets staff_auth_resets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_auth_resets
    ADD CONSTRAINT staff_auth_resets_pkey PRIMARY KEY (profile_id);


--
-- Name: staff_auth_resets staff_auth_resets_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_auth_resets
    ADD CONSTRAINT staff_auth_resets_token_key UNIQUE (token);


--
-- Name: student_import_runs student_import_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_import_runs
    ADD CONSTRAINT student_import_runs_pkey PRIMARY KEY (id);


--
-- Name: teacher_registration_claims teacher_registration_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_registration_claims
    ADD CONSTRAINT teacher_registration_claims_pkey PRIMARY KEY (profile_id);


--
-- Name: teacher_registration_claims teacher_registration_claims_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_registration_claims
    ADD CONSTRAINT teacher_registration_claims_token_key UNIQUE (token);


--
-- Name: admin_deleted_grade_records_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_deleted_grade_records_date ON public.admin_deleted_grade_records USING btree (deleted_at DESC, id);


--
-- Name: admin_deleted_grade_records_original; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_deleted_grade_records_original ON public.admin_deleted_grade_records USING btree (original_record_id, deleted_at DESC);


--
-- Name: assignment_files_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assignment_files_assignment ON public.assignment_files USING btree (assignment_id, created_at);


--
-- Name: assignment_files_record; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assignment_files_record ON public.assignment_files USING btree (record_id, created_at);


--
-- Name: deleted_grade_assignment_files; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deleted_grade_assignment_files ON public.assignment_files USING btree (deleted_record_id, created_at);


--
-- Name: deleted_grade_assignments; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deleted_grade_assignments ON public.grade_assignments USING btree (deleted_record_id, round_number);


--
-- Name: deleted_grade_audit; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deleted_grade_audit ON public.audit_log USING btree (deleted_record_id, created_at);


--
-- Name: grade_assignments_record; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_assignments_record ON public.grade_assignments USING btree (record_id, round_number);


--
-- Name: grade_corrections_record_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_corrections_record_time ON public.grade_corrections USING btree (record_id, changed_at DESC);


--
-- Name: grade_corrections_teacher; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_corrections_teacher ON public.grade_corrections USING gin (teacher_id);


--
-- Name: grade_record_history_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_record_history_status_idx ON public.grade_record_history USING btree (status);


--
-- Name: grade_record_history_student_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_record_history_student_id_status_idx ON public.grade_record_history USING btree (student_id, status);


--
-- Name: grade_record_history_teacher_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grade_record_history_teacher_id_idx ON public.grade_record_history USING gin (teacher_id);


--
-- Name: grades_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grades_status ON public.grade_records USING btree (status);


--
-- Name: grades_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grades_student ON public.grade_records USING btree (student_id, status);


--
-- Name: grades_teachers; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX grades_teachers ON public.grade_records USING gin (teacher_id);


--
-- Name: history_archive; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX history_archive ON public.grade_record_history USING btree (archived_at DESC, id);


--
-- Name: history_audit; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX history_audit ON public.audit_log USING btree (archived_record_id, created_at);


--
-- Name: history_files; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX history_files ON public.assignment_files USING btree (archived_record_id, created_at);


--
-- Name: history_student_archive; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX history_student_archive ON public.grade_record_history USING btree (student_id, archived_at DESC, id);


--
-- Name: history_teachers; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX history_teachers ON public.grade_record_history USING gin (teacher_id);


--
-- Name: login_role_sessions_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX login_role_sessions_user ON public.login_role_sessions USING btree (user_id);


--
-- Name: profiles_manager_username; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profiles_manager_username ON public.profiles USING btree (username) WHERE (username IS NOT NULL);


--
-- Name: profiles_staff_citizen_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profiles_staff_citizen_hash ON public.profiles USING btree (staff_citizen_hash) WHERE (staff_citizen_hash IS NOT NULL);


--
-- Name: profiles_student_classroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_student_classroom ON public.profiles USING btree (classroom, student_code) WHERE (role = 'student'::public.app_role);


--
-- Name: profiles_student_status_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_student_status_class ON public.profiles USING btree (student_status, classroom, student_code) WHERE (role = 'student'::public.app_role);


--
-- Name: push_subscriptions_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX push_subscriptions_user ON public.push_subscriptions USING btree (user_id);


--
-- Name: reset_files; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reset_files ON public.assignment_files USING btree (reset_history_id);


--
-- Name: reset_history_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reset_history_student ON public.grade_reset_history USING btree (student_id);


--
-- Name: reset_history_teachers; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reset_history_teachers ON public.grade_reset_history USING gin (teacher_id);


--
-- Name: site_schedule archive_on_schedule_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER archive_on_schedule_change BEFORE UPDATE OF opens_at, closes_at ON public.site_schedule FOR EACH ROW EXECUTE FUNCTION public.archive_on_schedule_change();


--
-- Name: profiles bump_account_revision; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER bump_account_revision BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.bump_account_revision();


--
-- Name: grade_records check_live_grade_people; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_live_grade_people BEFORE INSERT OR UPDATE OF student_id, teacher_id ON public.grade_records FOR EACH ROW EXECUTE FUNCTION public.check_live_grade_people();


--
-- Name: profiles forget_unused_profile_identity; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER forget_unused_profile_identity AFTER DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.forget_unused_profile_identity();


--
-- Name: profile_roles guard_staff_reset; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_staff_reset BEFORE INSERT OR DELETE OR UPDATE ON public.profile_roles FOR EACH ROW EXECUTE FUNCTION public.guard_staff_reset();


--
-- Name: profiles guard_staff_reset; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_staff_reset BEFORE DELETE OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_staff_reset();


--
-- Name: teacher_registration_claims guard_staff_reset; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_staff_reset BEFORE INSERT ON public.teacher_registration_claims FOR EACH ROW EXECUTE FUNCTION public.guard_staff_reset();


--
-- Name: profiles prevent_assigned_teacher_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER prevent_assigned_teacher_delete BEFORE DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.prevent_assigned_teacher_delete();


--
-- Name: profiles remember_profile_identity; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER remember_profile_identity BEFORE INSERT OR UPDATE OF full_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.remember_profile_identity();


--
-- Name: grade_records skip_archived_grade_import; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER skip_archived_grade_import BEFORE INSERT ON public.grade_records FOR EACH ROW EXECUTE FUNCTION public.skip_archived_grade_import();


--
-- Name: admin_deleted_grade_records admin_deleted_grade_records_deleted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_deleted_grade_records
    ADD CONSTRAINT admin_deleted_grade_records_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: assignment_files assignment_files_archived_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_archived_record_id_fkey FOREIGN KEY (archived_record_id) REFERENCES public.grade_record_history(id);


--
-- Name: assignment_files assignment_files_assignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES public.grade_assignments(id) ON DELETE CASCADE;


--
-- Name: assignment_files assignment_files_deleted_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_deleted_record_id_fkey FOREIGN KEY (deleted_record_id) REFERENCES public.admin_deleted_grade_records(id);


--
-- Name: assignment_files assignment_files_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.grade_records(id) ON DELETE CASCADE;


--
-- Name: assignment_files assignment_files_reset_history_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_reset_history_id_fkey FOREIGN KEY (reset_history_id) REFERENCES public.grade_reset_history(id);


--
-- Name: assignment_files assignment_files_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_files
    ADD CONSTRAINT assignment_files_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.profile_identities(id);


--
-- Name: audit_log audit_log_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.profiles(id);


--
-- Name: audit_log audit_log_archived_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_archived_record_id_fkey FOREIGN KEY (archived_record_id) REFERENCES public.grade_record_history(id);


--
-- Name: audit_log audit_log_deleted_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_deleted_record_id_fkey FOREIGN KEY (deleted_record_id) REFERENCES public.admin_deleted_grade_records(id);


--
-- Name: audit_log audit_log_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.grade_records(id);


--
-- Name: grade_assignments grade_assignments_archived_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_archived_record_id_fkey FOREIGN KEY (archived_record_id) REFERENCES public.grade_record_history(id);


--
-- Name: grade_assignments grade_assignments_deleted_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_deleted_record_id_fkey FOREIGN KEY (deleted_record_id) REFERENCES public.admin_deleted_grade_records(id);


--
-- Name: grade_assignments grade_assignments_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.grade_records(id) ON DELETE CASCADE;


--
-- Name: grade_assignments grade_assignments_reset_history_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_assignments
    ADD CONSTRAINT grade_assignments_reset_history_id_fkey FOREIGN KEY (reset_history_id) REFERENCES public.grade_reset_history(id);


--
-- Name: grade_records grade_records_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_records
    ADD CONSTRAINT grade_records_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.profile_identities(id);


--
-- Name: grade_reset_history grade_reset_history_closes_at_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_reset_history
    ADD CONSTRAINT grade_reset_history_closes_at_fkey FOREIGN KEY (closes_at) REFERENCES public.school_period_closures(closes_at);


--
-- Name: grade_reset_history grade_reset_history_reset_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_reset_history
    ADD CONSTRAINT grade_reset_history_reset_by_fkey FOREIGN KEY (reset_by) REFERENCES public.profile_identities(id);


--
-- Name: grade_record_history history_student_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grade_record_history
    ADD CONSTRAINT history_student_fk FOREIGN KEY (student_id) REFERENCES public.profile_identities(id);


--
-- Name: login_role_sessions login_role_sessions_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_role_sessions
    ADD CONSTRAINT login_role_sessions_session_id_fkey FOREIGN KEY (session_id) REFERENCES auth.sessions(id) ON DELETE CASCADE;


--
-- Name: login_role_sessions login_role_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_role_sessions
    ADD CONSTRAINT login_role_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profile_roles profile_roles_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_roles
    ADD CONSTRAINT profile_roles_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: staff_auth_resets staff_auth_resets_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_auth_resets
    ADD CONSTRAINT staff_auth_resets_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: student_import_runs student_import_runs_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_import_runs
    ADD CONSTRAINT student_import_runs_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: teacher_registration_claims teacher_registration_claims_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_registration_claims
    ADD CONSTRAINT teacher_registration_claims_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;


--
-- Name: admin_deleted_grade_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_deleted_grade_records ENABLE ROW LEVEL SECURITY;

--
-- Name: admin_deleted_grade_records admin_deleted_grade_records_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_deleted_grade_records_read ON public.admin_deleted_grade_records FOR SELECT TO authenticated USING ((public.my_role() = 'admin'::public.app_role));


--
-- Name: grade_assignments archived_assignments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY archived_assignments_read ON public.grade_assignments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.grade_record_history h
  WHERE (h.id = grade_assignments.archived_record_id))));


--
-- Name: audit_log archived_audit_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY archived_audit_read ON public.audit_log FOR SELECT TO authenticated USING (((public.my_role() = 'academic'::public.app_role) AND (archived_record_id IS NOT NULL)));


--
-- Name: assignment_files archived_files_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY archived_files_read ON public.assignment_files FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.grade_record_history h
  WHERE (h.id = assignment_files.archived_record_id))));


--
-- Name: assignment_files; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignment_files ENABLE ROW LEVEL SECURITY;

--
-- Name: assignment_files assignment_files_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY assignment_files_read ON public.assignment_files FOR SELECT TO authenticated USING ((public.site_is_open() AND (EXISTS ( SELECT 1
   FROM public.grade_records g
  WHERE ((g.id = assignment_files.record_id) AND (((public.my_role() = 'student'::public.app_role) AND (g.student_id = auth.uid())) OR ((public.my_role() = 'teacher'::public.app_role) AND (g.teacher_id @> ARRAY[auth.uid()])) OR (public.my_role() = 'academic'::public.app_role)))))));


--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log audit_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_read ON public.audit_log FOR SELECT TO authenticated USING ((public.site_is_open() AND (public.my_role() = 'academic'::public.app_role)));


--
-- Name: grade_assignments deleted_assignments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY deleted_assignments_read ON public.grade_assignments FOR SELECT TO authenticated USING (((public.my_role() = 'admin'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.admin_deleted_grade_records d
  WHERE (d.id = grade_assignments.deleted_record_id)))));


--
-- Name: audit_log deleted_audit_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY deleted_audit_read ON public.audit_log FOR SELECT TO authenticated USING (((public.my_role() = 'admin'::public.app_role) AND (deleted_record_id IS NOT NULL)));


--
-- Name: assignment_files deleted_files_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY deleted_files_read ON public.assignment_files FOR SELECT TO authenticated USING (((public.my_role() = 'admin'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.admin_deleted_grade_records d
  WHERE (d.id = assignment_files.deleted_record_id)))));


--
-- Name: grade_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grade_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_assignments grade_assignments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY grade_assignments_read ON public.grade_assignments FOR SELECT TO authenticated USING ((public.site_is_open() AND (EXISTS ( SELECT 1
   FROM public.grade_records g
  WHERE ((g.id = grade_assignments.record_id) AND (((public.my_role() = 'student'::public.app_role) AND (g.student_id = auth.uid())) OR ((public.my_role() = 'teacher'::public.app_role) AND (g.teacher_id @> ARRAY[auth.uid()])) OR (public.my_role() = 'academic'::public.app_role)))))));


--
-- Name: grade_corrections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grade_corrections ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_corrections grade_corrections_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY grade_corrections_read ON public.grade_corrections FOR SELECT TO authenticated USING ((((public.my_role() = 'student'::public.app_role) AND (student_id = ( SELECT auth.uid() AS uid))) OR ((public.my_role() = 'teacher'::public.app_role) AND (teacher_id @> ARRAY[( SELECT auth.uid() AS uid)])) OR (public.my_role() = 'academic'::public.app_role)));


--
-- Name: grade_record_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grade_record_history ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grade_records ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_reset_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grade_reset_history ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_record_history history_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY history_read ON public.grade_record_history FOR SELECT TO authenticated USING ((((public.my_role() = 'student'::public.app_role) AND (student_id = ( SELECT auth.uid() AS uid))) OR ((public.my_role() = 'teacher'::public.app_role) AND (teacher_id @> ARRAY[( SELECT auth.uid() AS uid)])) OR (public.my_role() = 'academic'::public.app_role)));


--
-- Name: assignment_files live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.assignment_files AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: audit_log live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.audit_log AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: grade_assignments live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.grade_assignments AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: grade_corrections live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.grade_corrections AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: grade_record_history live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.grade_record_history AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: grade_records live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.grade_records AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: grade_reset_history live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.grade_reset_history AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: login_attempts live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.login_attempts AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: login_role_sessions live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.login_role_sessions AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: profile_roles live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.profile_roles AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: profiles live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.profiles AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: push_subscriptions live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.push_subscriptions AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: school_period_closures live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.school_period_closures AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: site_schedule live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.site_schedule AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: student_import_runs live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.student_import_runs AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: teacher_registration_claims live_account_session; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_account_session ON public.teacher_registration_claims AS RESTRICTIVE TO authenticated USING (( SELECT public.live_profile_session() AS live_profile_session)) WITH CHECK (( SELECT public.live_profile_session() AS live_profile_session));


--
-- Name: login_attempts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

--
-- Name: login_role_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.login_role_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles own_profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_profile ON public.profiles FOR SELECT TO authenticated USING ((id = auth.uid()));


--
-- Name: profile_identities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_identities ENABLE ROW LEVEL SECURITY;

--
-- Name: profile_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: grade_records records_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY records_read ON public.grade_records FOR SELECT TO authenticated USING ((( SELECT public.site_is_open() AS site_is_open) AND (((( SELECT public.my_role() AS my_role) = 'student'::public.app_role) AND (student_id = ( SELECT auth.uid() AS uid))) OR ((( SELECT public.my_role() AS my_role) = 'teacher'::public.app_role) AND (teacher_id @> ARRAY[( SELECT auth.uid() AS uid)])) OR (( SELECT public.my_role() AS my_role) = 'academic'::public.app_role))));


--
-- Name: grade_assignments reset_assignments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY reset_assignments_read ON public.grade_assignments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.grade_reset_history h
  WHERE (h.id = grade_assignments.reset_history_id))));


--
-- Name: assignment_files reset_files_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY reset_files_read ON public.assignment_files FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.grade_reset_history h
  WHERE (h.id = assignment_files.reset_history_id))));


--
-- Name: grade_reset_history reset_history_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY reset_history_read ON public.grade_reset_history FOR SELECT TO authenticated USING ((((public.my_role() = 'student'::public.app_role) AND (student_id = ( SELECT auth.uid() AS uid))) OR ((public.my_role() = 'teacher'::public.app_role) AND (teacher_id @> ARRAY[( SELECT auth.uid() AS uid)])) OR (public.my_role() = 'academic'::public.app_role)));


--
-- Name: site_schedule schedule_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY schedule_read ON public.site_schedule FOR SELECT TO authenticated USING ((public.my_role() IS NOT NULL));


--
-- Name: school_period_closures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.school_period_closures ENABLE ROW LEVEL SECURITY;

--
-- Name: site_schedule; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.site_schedule ENABLE ROW LEVEL SECURITY;

--
-- Name: staff_auth_resets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.staff_auth_resets ENABLE ROW LEVEL SECURITY;

--
-- Name: student_import_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.student_import_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: teacher_registration_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.teacher_registration_claims ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict izxfoKMd4Fi4yPkFOOI4FVgt248SULW8UobiylZKfJ5Odf9OgFtjmPexwc3ol59

