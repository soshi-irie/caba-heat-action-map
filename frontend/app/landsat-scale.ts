export const surfaceTemperatureScale = {
  color: "#e65100",
  min: 20,
  max: 50,
};

export const vegetationScale = {
  color: "#16803d",
  min: 0,
  max: 0.8,
};

export function getLandsatOpacity(
  value: number,
  scale: { min: number; max: number },
): number {
  return Math.max(0, Math.min((value - scale.min) / (scale.max - scale.min), 1));
}
