/** 1st, 2nd, 3rd, 4th… */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return n + ((!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th');
}
