export const HABIT_COLOR_PALETTE = [
  '#f43f5e', // Coral (ancla principal)
  '#5b9aa9', // Azul pizarra
  '#45a29e', // Turquesa petróleo
  '#649e84', // Verde salvia
  '#c86b98', // Frambuesa apagado
  '#738fa7', // Acero nórdico
] as const;

export function getHabitColor(habitId: number): string {
  return HABIT_COLOR_PALETTE[Math.abs(habitId) % HABIT_COLOR_PALETTE.length];
}