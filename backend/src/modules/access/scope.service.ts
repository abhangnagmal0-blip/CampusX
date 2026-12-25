// scope.service.ts - SCOPE checks: not just "is this a teacher?" but "is it THEIR class?".
// The database PDF requires verifying role AND exact scope on every protected API.
// Every check runs inside withTenantTransaction so PostgreSQL RLS is active as a second defense layer.
//
// Visibility rules (confirmed with you):
//   Student -> only their own profile
//   Teacher -> students in classes they teach (a division, or a minor-subject roster)
//   HOD     -> students of programmes in their department
//   Admin   -> everyone in the college
import { withTenantTransaction, type Db } from '../../config/db';
import type { Actor } from './actor';

export async function canViewStudent(actor: Actor, studentProfileId: string): Promise<boolean> {
  return withTenantTransaction(actor.institutionId, async (client) => {
    if (actor.roles.includes('ADMIN')) {
      if (
        await exists(
          client,
          'SELECT 1 FROM student_profiles WHERE id = $1 AND institution_id = $2',
          [studentProfileId, actor.institutionId],
        )
      ) {
        return true;
      }
    }
    if (actor.roles.includes('STUDENT')) {
      if (
        await exists(
          client,
          'SELECT 1 FROM student_profiles WHERE id = $1 AND institution_id = $2 AND membership_id = $3',
          [studentProfileId, actor.institutionId, actor.membershipId],
        )
      ) {
        return true;
      }
    }
    if (actor.roles.includes('HOD')) {
      if (
        await exists(
          client,
          `SELECT 1
           FROM student_enrollments e
           JOIN class_sections cs ON cs.id = e.class_section_id AND cs.institution_id = e.institution_id
           JOIN programs p ON p.id = cs.program_id AND p.institution_id = cs.institution_id
           JOIN department_hod_assignments h ON h.department_id = p.department_id
                AND h.institution_id = p.institution_id AND h.membership_id = $3 AND h.end_date IS NULL
           WHERE e.student_profile_id = $1 AND e.institution_id = $2 AND e.status = 'ACTIVE'`,
          [studentProfileId, actor.institutionId, actor.membershipId],
        )
      ) {
        return true;
      }
    }
    if (actor.roles.includes('TEACHER')) {
      if (
        await exists(
          client,
          `SELECT 1
           FROM student_enrollments e
           JOIN course_offerings o ON o.institution_id = e.institution_id
                AND o.faculty_membership_id = $3 AND o.is_active
           WHERE e.student_profile_id = $1 AND e.institution_id = $2 AND e.status = 'ACTIVE'
             AND ( (o.offering_type = 'CLASS' AND o.class_section_id = e.class_section_id)
                OR (o.offering_type = 'ROSTER' AND EXISTS (
                      SELECT 1 FROM course_offering_students s
                      WHERE s.course_offering_id = o.id AND s.enrollment_id = e.id)) )`,
          [studentProfileId, actor.institutionId, actor.membershipId],
        )
      ) {
        return true;
      }
    }
    return false;
  });
}

// Can this person manage (take attendance, enter marks, create assignments for) an offering?
//   Teacher -> only their own offerings. HOD -> offerings of subjects in their department. Admin -> all.
export async function canManageOffering(actor: Actor, offeringId: string): Promise<boolean> {
  return withTenantTransaction(actor.institutionId, async (client) => {
    if (actor.roles.includes('ADMIN')) {
      if (
        await exists(
          client,
          'SELECT 1 FROM course_offerings WHERE id = $1 AND institution_id = $2',
          [offeringId, actor.institutionId],
        )
      ) {
        return true;
      }
    }
    if (actor.roles.includes('TEACHER')) {
      if (
        await exists(
          client,
          'SELECT 1 FROM course_offerings WHERE id = $1 AND institution_id = $2 AND faculty_membership_id = $3',
          [offeringId, actor.institutionId, actor.membershipId],
        )
      ) {
        return true;
      }
    }
    if (actor.roles.includes('HOD')) {
      if (
        await exists(
          client,
          `SELECT 1 FROM course_offerings o
           JOIN subjects sb ON sb.id = o.subject_id AND sb.institution_id = o.institution_id
           JOIN department_hod_assignments h ON h.department_id = sb.department_id
                AND h.institution_id = sb.institution_id AND h.membership_id = $3 AND h.end_date IS NULL
           WHERE o.id = $1 AND o.institution_id = $2`,
          [offeringId, actor.institutionId, actor.membershipId],
        )
      ) {
        return true;
      }
    }
    return false;
  });
}

async function exists(db: Db, sql: string, params: unknown[]): Promise<boolean> {
  const r = await db.query(`SELECT EXISTS (${sql}) AS ok`, params);
  return r.rows[0].ok === true;
}
