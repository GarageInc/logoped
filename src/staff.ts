export type StaffRole = 'therapist' | 'staff';

export type StaffMember = {
  id: string;
  name: string;
  role: StaffRole;
  city: string;
  about: string;
  verified: boolean;
};

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'therapist' || value === 'staff';
}

export function staffRoleLabel(role: StaffRole) {
  return role === 'therapist' ? 'Логопед' : 'Сотрудник';
}
