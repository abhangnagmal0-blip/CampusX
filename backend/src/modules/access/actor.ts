// actor.ts - "who is making this request". Built from the database on every request,
// so a suspended user or a removed role takes effect immediately, not after token expiry.
export type Role = 'STUDENT' | 'TEACHER' | 'HOD' | 'ADMIN';

export interface Actor {
  userId: string;
  membershipId: string;
  institutionId: string;
  email: string;
  fullName: string;
  roles: Role[];
  isActive: boolean;
  membershipStatus: string;
  institutionStatus: string;
  mustChangePassword: boolean;
}
