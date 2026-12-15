export function getDefaultPathForRole(role: string | null | undefined): string {
  switch (role) {
    case 'courier':
      return '/courier';
    case 'client':
      return '/home';
    case 'merchant':
      return '/merchant';
    default:
      return '/login';
  }
}
