CREATE OR REPLACE VIEW public.v_attendance_summary
WITH (security_invoker = true)
AS
SELECT
    s.institution_id,
    r.enrollment_id,
    s.course_offering_id,
    COUNT(*) AS total_sessions,
    COUNT(*) FILTER (WHERE r.status = 'PRESENT'::text) AS present_sessions,
    ROUND(
        (100.0 * COUNT(*) FILTER (WHERE r.status = 'PRESENT'::text))::numeric
        / COUNT(*)::numeric,
        2
    ) AS attendance_percent
FROM public.attendance_sessions s
JOIN public.attendance_records r
    ON r.session_id = s.id
   AND r.institution_id = s.institution_id
WHERE s.status <> 'CANCELLED'::text
GROUP BY s.institution_id, r.enrollment_id, s.course_offering_id;

CREATE OR REPLACE VIEW public.v_events
WITH (security_invoker = true)
AS
SELECT
    e.id,
    e.institution_id,
    e.title,
    e.description,
    e.location,
    e.starts_at,
    e.ends_at,
    e.registration_url,
    e.department_id,
    e.is_cancelled,
    e.created_by,
    e.created_at,
    e.updated_at,
    CASE
        WHEN e.is_cancelled THEN 'CANCELLED'::text
        WHEN now() < e.starts_at THEN 'UPCOMING'::text
        WHEN now() <= e.ends_at THEN 'ONGOING'::text
        ELSE 'COMPLETED'::text
    END AS status
FROM public.events e;
