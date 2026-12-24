import { describe, expect, it } from 'vitest';
import {
  clampPositionToWorkArea,
  computeDefaultWidgetPosition,
  isPositionInsideWorkArea,
  resolveWidgetPosition,
  type DisplayWorkArea,
} from '../../src/main/windows/floating-widget-positioning.js';

const PRIMARY: DisplayWorkArea = { x: 0, y: 0, width: 1920, height: 1040 };
const SECONDARY: DisplayWorkArea = { x: 1920, y: 0, width: 1920, height: 1040 };
const SIZE = { width: 320, height: 124 };

describe('Floating widget positioning', () => {
  it('places the widget near the bottom-right of the primary work area with margin', () => {
    const pos = computeDefaultWidgetPosition(PRIMARY, SIZE, 20);
    expect(pos).toEqual({ x: 1580, y: 896 });
  });

  it('keeps valid stored coordinates on the primary display', () => {
    const pos = resolveWidgetPosition({ x: 100, y: 200 }, [PRIMARY], PRIMARY, SIZE);
    expect(pos).toEqual({ x: 100, y: 200 });
  });

  it('keeps valid stored coordinates on a secondary display', () => {
    const pos = resolveWidgetPosition(
      { x: 2100, y: 300 },
      [PRIMARY, SECONDARY],
      PRIMARY,
      SIZE,
    );
    expect(pos).toEqual({ x: 2100, y: 300 });
  });

  it('falls back to primary bottom-right when secondary display is disconnected', () => {
    const pos = resolveWidgetPosition({ x: 2100, y: 300 }, [PRIMARY], PRIMARY, SIZE);
    expect(pos).toEqual(computeDefaultWidgetPosition(PRIMARY, SIZE));
  });

  it('falls back when stored position is partly or wholly outside bounds or invalid', () => {
    expect(
      resolveWidgetPosition({ x: 1700, y: 900 }, [PRIMARY], PRIMARY, SIZE),
    ).toEqual(computeDefaultWidgetPosition(PRIMARY, SIZE));
    expect(
      resolveWidgetPosition({ x: -500, y: -500 }, [PRIMARY], PRIMARY, SIZE),
    ).toEqual(computeDefaultWidgetPosition(PRIMARY, SIZE));
    expect(
      resolveWidgetPosition({ x: Number.NaN, y: 10 }, [PRIMARY], PRIMARY, SIZE),
    ).toEqual(computeDefaultWidgetPosition(PRIMARY, SIZE));
  });

  it('clamps out-of-range positions within work area', () => {
    expect(clampPositionToWorkArea({ x: -50, y: 5000 }, PRIMARY, SIZE)).toEqual({
      x: 0,
      y: 916,
    });
    expect(isPositionInsideWorkArea({ x: 0, y: 0 }, PRIMARY, SIZE)).toBe(true);
    expect(isPositionInsideWorkArea({ x: 1800, y: 0 }, PRIMARY, SIZE)).toBe(false);
  });
});
