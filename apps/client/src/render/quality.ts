export type QualityId = 'low' | 'medium' | 'high';
export interface Quality { id: QualityId; pixelRatio: number; shadow: number; rings: number; radial: number; props: number; particles: number; antialias: boolean }
export const QUALITY: Record<QualityId, Quality> = {
  low: { id: 'low', pixelRatio: 1, shadow: 0, rings: 48, radial: 8, props: 0.45, particles: 0.5, antialias: false },
  medium: { id: 'medium', pixelRatio: 1.6, shadow: 1024, rings: 64, radial: 10, props: 0.65, particles: 1, antialias: true },
  high: { id: 'high', pixelRatio: 2, shadow: 2048, rings: 110, radial: 16, props: 1, particles: 1, antialias: true },
};
