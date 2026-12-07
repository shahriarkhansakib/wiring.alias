import type { Persona } from '@alias/contracts';

/** The names of the staff assigned to a client, in the order the client lists them. */
export function assignedStaffNames(assignedStaffIds: readonly string[], staff: readonly Persona[]) {
  return assignedStaffIds
    .map((id) => staff.find((member) => member.id === id)?.name)
    .filter((name): name is string => name !== undefined);
}
