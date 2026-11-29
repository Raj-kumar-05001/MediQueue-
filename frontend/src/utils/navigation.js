export const ROLE_DASHBOARDS = {
  patient: '/patient/dashboard',
  doctor: '/doctor/dashboard',
  receptionist: '/receptionist/dashboard',
  admin: '/admin/dashboard',
};

export function getDashboardPath(role) {
  return ROLE_DASHBOARDS[role] || '/';
}
