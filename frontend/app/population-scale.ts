export const elderlyPopulationColor = "#ff0000";
export const elderlyPopulationScaleMax = 30;

export function getElderlyPopulationOpacity(percentage: number): number {
  return Math.min(percentage / elderlyPopulationScaleMax, 1);
}
