import type { Db } from '../../config/db';
import type { Role } from '../access/actor';

export async function findInstitutionByCode(db: Db, code: string): Promise<{ id: string; name: string } | null> {
  const r = await db.query(
    `SELECT id, name FROM institutions WHERE upper(code) = upper($1) AND status = 'ACTIVE'`,
    [code],
  );
  return r.rows[0] ?? null;
}

export async function listClassSectionsByInstitution(db: Db, institutionId: string) {
  const r = await db.query(
    `SELECT cs.id, cs.name AS division, s.number AS semester_number, p.code AS program_code
     FROM class_sections cs
     JOIN semesters s ON s.id = cs.semester_id AND s.institution_id = cs.institution_id
     JOIN programs p ON p.id = s.program_id AND p.institution_id = cs.institution_id
     WHERE cs.institution_id = $1
     ORDER BY p.code, s.number, cs.name`,
    [institutionId],
  );
  return r.rows;
}

export async function findRoleId(db: Db, code: Role): Promise<string | null> {
  const r = await db.query(`SELECT id FROM roles WHERE code = $1`, [code]);
  return r.rows[0]?.id ?? null;
}

export async function findUserIdByEmail(db: Db, email: string): Promise<string | null> {
  const r = await db.query(`SELECT id FROM users WHERE email = $1`, [email]);
  return r.rows[0]?.id ?? null;
}

export async function createUser(
  db: Db,
  email: string,
  fullName: string,
  passwordHash: string | null,
): Promise<string> {
  const r = await db.query(
    `INSERT INTO users (email, full_name, password_hash, is_active, must_change_password)
     VALUES ($1, $2, $3, true, false)
     RETURNING id`,
    [email, fullName, passwordHash],
  );
  return r.rows[0].id;
}

export async function createMembership(
  db: Db,
  institutionId: string,
  userId: string,
  status: 'PENDING' | 'INVITED' | 'ACTIVE',
): Promise<string> {
  const r = await db.query(
    `INSERT INTO institution_memberships (institution_id, user_id, status)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [institutionId, userId, status],
  );
  return r.rows[0].id;
}

export async function assignMembershipRole(db: Db, membershipId: string, roleId: string): Promise<void> {
  await db.query(
    `INSERT INTO membership_roles (membership_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [membershipId, roleId],
  );
}

export async function createStudentProfile(
  db: Db,
  institutionId: string,
  membershipId: string,
  admissionNo: string,
): Promise<string> {
  const r = await db.query(
    `INSERT INTO student_profiles (institution_id, membership_id, admission_no)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [institutionId, membershipId, admissionNo],
  );
  return r.rows[0].id;
}

export async function createStudentEnrollment(
  db: Db,
  institutionId: string,
  studentProfileId: string,
  classSectionId: string,
  rollNumber: string,
): Promise<void> {
  await db.query(
    `INSERT INTO student_enrollments (institution_id, student_profile_id, class_section_id, roll_number, status)
     VALUES ($1, $2, $3, $4, 'ACTIVE')`,
    [institutionId, studentProfileId, classSectionId, rollNumber],
  );
}

export async function createFacultyProfile(
  db: Db,
  institutionId: string,
  membershipId: string,
  staffCode: string,
  departmentId?: string,
): Promise<void> {
  await db.query(
    `INSERT INTO faculty_profiles (institution_id, membership_id, staff_code, department_id)
     VALUES ($1, $2, $3, $4)`,
    [institutionId, membershipId, staffCode, departmentId ?? null],
  );
}

export async function listInstitutionUsers(db: Db, institutionId: string, status?: string) {
  const r = await db.query(
    `SELECT m.id AS membership_id, m.status, m.created_at,
            u.id AS user_id, u.email, u.full_name, u.email_verified_at, u.last_login_at,
            COALESCE(array_agg(ro.code) FILTER (WHERE ro.code IS NOT NULL), '{}') AS roles,
            sp.admission_no, fp.staff_code
     FROM institution_memberships m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN membership_roles mr ON mr.membership_id = m.id
     LEFT JOIN roles ro ON ro.id = mr.role_id
     LEFT JOIN student_profiles sp ON sp.membership_id = m.id AND sp.institution_id = m.institution_id
     LEFT JOIN faculty_profiles fp ON fp.membership_id = m.id AND fp.institution_id = m.institution_id
     WHERE m.institution_id = $1
       AND ($2::text IS NULL OR m.status = $2)
     GROUP BY m.id, u.id, sp.admission_no, fp.staff_code
     ORDER BY m.created_at DESC
     LIMIT 200`,
    [institutionId, status ?? null],
  );
  return r.rows;
}

export async function findPendingMembership(db: Db, institutionId: string, membershipId: string) {
  const r = await db.query(
    `SELECT m.id, m.user_id, m.status, u.email, u.full_name, u.email_verified_at
     FROM institution_memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.id = $1 AND m.institution_id = $2
     FOR UPDATE OF m`,
    [membershipId, institutionId],
  );
  return r.rows[0] ?? null;
}

export async function updateMembershipStatus(
  db: Db,
  institutionId: string,
  membershipId: string,
  status: 'ACTIVE' | 'SUSPENDED',
) {
  await db.query(
    `UPDATE institution_memberships SET status = $1 WHERE id = $2 AND institution_id = $3`,
    [status, membershipId, institutionId],
  );
}

export async function createImportBatch(
  db: Db,
  params: {
    institutionId: string;
    importType: 'STUDENTS' | 'FACULTY';
    fileName: string;
    status: 'COMMITTED' | 'FAILED';
    totalRows: number;
    errorRows: number;
    errors: Array<{ row: number; message: string }>;
    createdBy: string;
  },
) {
  const r = await db.query(
    `INSERT INTO import_batches
       (institution_id, import_type, file_name, status, total_rows, error_rows, errors, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, import_type, file_name, status, total_rows, error_rows, errors, created_at`,
    [
      params.institutionId,
      params.importType,
      params.fileName,
      params.status,
      params.totalRows,
      params.errorRows,
      JSON.stringify(params.errors),
      params.createdBy,
    ],
  );
  return r.rows[0];
}
