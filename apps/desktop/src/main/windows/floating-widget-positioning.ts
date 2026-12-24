import type { WidgetPosition } from '@voiceflow/shared-types';
import { FLOATING_WIDGET_DIMENSIONS } from './floating-widget-config.js';

export interface DisplayWorkArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WidgetBounds {
  readonly width: number;
  readonly height: number;
}

export function computeDefaultWidgetPosition(
  primaryWorkArea: DisplayWorkArea,
  widgetSize: WidgetBounds = FLOATING_WIDGET_DIMENSIONS,
  margin: number = FLOATING_WIDGET_DIMENSIONS.margin,
): WidgetPosition {
  const x = Math.round(primaryWorkArea.x + primaryWorkArea.width - widgetSize.width - margin);
  const y = Math.round(
    primaryWorkArea.y + primaryWorkArea.height - widgetSize.height - margin,
  );

  return clampPositionToWorkArea({ x, y }, primaryWorkArea, widgetSize);
}

export function clampPositionToWorkArea(
  position: WidgetPosition,
  workArea: DisplayWorkArea,
  widgetSize: WidgetBounds = FLOATING_WIDGET_DIMENSIONS,
): WidgetPosition {
  const minX = workArea.x;
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - widgetSize.width);
  const minY = workArea.y;
  const maxY = Math.max(workArea.y, workArea.y + workArea.height - widgetSize.height);

  return {
    x: Math.round(Math.min(Math.max(position.x, minX), maxX)),
    y: Math.round(Math.min(Math.max(position.y, minY), maxY)),
  };
}

export function isPositionInsideWorkArea(
  position: WidgetPosition,
  workArea: DisplayWorkArea,
  widgetSize: WidgetBounds = FLOATING_WIDGET_DIMENSIONS,
): boolean {
  return (
    position.x >= workArea.x &&
    position.y >= workArea.y &&
    position.x + widgetSize.width <= workArea.x + workArea.width &&
    position.y + widgetSize.height <= workArea.y + workArea.height
  );
}

/**
 * Validates stored widget coordinates against all active displays' work areas.
 * Returns the stored position if completely visible on an active monitor, or
 * falls back to a safe bottom-right position on the primary display.
 */
export function resolveWidgetPosition(
  savedPosition: WidgetPosition | null,
  displays: readonly DisplayWorkArea[],
  primaryWorkArea: DisplayWorkArea,
  widgetSize: WidgetBounds = FLOATING_WIDGET_DIMENSIONS,
): WidgetPosition {
  if (
    savedPosition &&
    Number.isFinite(savedPosition.x) &&
    Number.isFinite(savedPosition.y)
  ) {
    const isVisibleOnAnyDisplay = displays.some((workArea) =>
      isPositionInsideWorkArea(savedPosition, workArea, widgetSize),
    );
    if (isVisibleOnAnyDisplay) {
      return {
        x: Math.round(savedPosition.x),
        y: Math.round(savedPosition.y),
      };
    }
  }

  return computeDefaultWidgetPosition(primaryWorkArea, widgetSize);
}
