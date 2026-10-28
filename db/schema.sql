--
-- PostgreSQL database dump
--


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
-- Name: delete_sessions_on_role_revoke(); Type: FUNCTION; Schema: public; Owner: -
--

-- ถอดบทบาทบุคลากรออกจาก profile_roles แล้วลบ session ของบทบาทนั้นทันที
CREATE FUNCTION public.delete_sessions_on_role_revoke() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  DELETE FROM public.login_role_sessions WHERE user_id = OLD.profile_id AND role = OLD.role;
  RETURN NULL;
END;
$$;


--
-- Name: delete_sessions_on_profile_role_change(); Type: FUNCTION; Schema: public; Owner: -
--

-- นักเรียนและผู้บริหารไม่ได้อยู่ใน profile_roles: เปลี่ยน profiles.role แล้วลบ session ของบทบาทเดิม
CREATE FUNCTION public.delete_sessions_on_profile_role_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  DELETE FROM public.login_role_sessions WHERE user_id = OLD.id AND role = OLD.role;
  RETURN NULL;
END;
$$;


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
    citizen_id_hash text,
    username text,
    student_status text DEFAULT 'active'::text NOT NULL,
    student_status_year integer,
    student_status_changed_at timestamp with time zone,
    learning_subject_group text,
    password text,
    CONSTRAINT profile_username_format CHECK (((username IS NULL) OR ((role = 'manager'::public.app_role) AND (username ~ '^[a-z][a-z0-9_.-]{2,39}$'::text)))),
    CONSTRAINT profiles_citizen_id_encrypted_check CHECK ((citizen_id_encrypted ~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$'::text)),
    CONSTRAINT profiles_citizen_id_hash_check CHECK ((citizen_id_hash ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT profiles_first_name_check CHECK (((length(first_name) >= 1) AND (length(first_name) <= 80))),
    CONSTRAINT profiles_full_name_check CHECK (((length(full_name) >= 1) AND (length(full_name) <= 150))),
    CONSTRAINT profiles_last_name_check CHECK (((length(last_name) >= 1) AND (length(last_name) <= 80))),
    CONSTRAINT profiles_learning_subject_group_check CHECK ((length(learning_subject_group) <= 200)),
    CONSTRAINT profiles_password_check CHECK ((password ~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$'::text)),
    CONSTRAINT profiles_name_prefix_check CHECK (((length(name_prefix) >= 1) AND (length(name_prefix) <= 40))),
    CONSTRAINT profiles_roll_number_check CHECK (((roll_number >= 1) AND (roll_number <= 999))),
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
-- Name: profiles_citizen_id_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profiles_citizen_id_hash ON public.profiles USING btree (citizen_id_hash) WHERE (citizen_id_hash IS NOT NULL);


--
-- Name: profiles_manager_username; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profiles_manager_username ON public.profiles USING btree (username) WHERE (username IS NOT NULL);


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
-- Name: profile_roles profile_roles_revoke_sessions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profile_roles_revoke_sessions AFTER DELETE OR UPDATE ON public.profile_roles FOR EACH ROW EXECUTE FUNCTION public.delete_sessions_on_role_revoke();


--
-- Name: profiles profiles_role_change_sessions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_role_change_sessions AFTER UPDATE OF role ON public.profiles FOR EACH ROW WHEN (((old.role IS DISTINCT FROM new.role) AND (old.role = ANY (ARRAY['student'::public.app_role, 'manager'::public.app_role])))) EXECUTE FUNCTION public.delete_sessions_on_profile_role_change();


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


