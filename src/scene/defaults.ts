/**
 * How the house is furnished on first visit (and after a reset). Every piece
 * is an ordinary placed object, so it can be moved, restyled or removed.
 *
 * Yaw: 0 faces +z (back to a wall on the low-z side), 180 faces -z,
 * 90 faces +x (back to a west wall), -90 faces -x (back to an east wall).
 */
import type { PlacedObject } from '../store/useAtelierStore';
import { CEIL as CEIL0, LEVEL_H } from './plan';

const UP = LEVEL_H;

let n = 0;
function F(kind: string, x: number, y: number, z: number, yaw = 0, variant = 0, color?: string): PlacedObject {
  const a = (yaw * Math.PI) / 180;
  return {
    id: `d${(n++).toString(36)}`,
    kind,
    position: [x, y, z],
    quaternion: [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
    scale: 1,
    variant,
    ...(color ? { color } : {}),
  };
}

export function defaultObjects(): PlacedObject[] {
  n = 0;
  return [
    // ---------------------------------------------------------------- living room
    F('tvUnit', -2.8, 0, 0.87, 0),
    F('tv', -2.8, 0.5, 0.87, 0, 0),
    F('fireplace', -0.83, 0, 1.85, -90),
    F('artwork', -0.663, 1.75, 1.85, -90, 1),
    F('rug', -2.8, 0, 2.45, 0, 1),
    F('coffeeTable', -2.8, 0, 2.45, 0),
    F('sofa', -2.8, 0, 3.55, 180),
    F('cushion', -3.45, 0.38, 3.3, 200, 0, '#a9b39a'),
    F('cushion', -2.15, 0.38, 3.3, 160, 0, '#b9826a'),
    F('armchair', -4.35, 0, 2.45, 100),
    F('sideTable', -4.45, 0, 3.6, 90),
    F('tableLamp', -4.45, 0.52, 3.6, 90),
    F('floorLamp', -4.45, 0, 4.5),
    F('bookcase', -4.77, 0, 1.15, 90),
    F('plant', -1.1, 0, 4.5, 0, 1),
    F('curtains', -2.9, 1.2, 4.937, 180),
    F('pendant', -2.8, CEIL0, 2.5, 0, 1),
    // ---------------------------------------------------------------- hall
    F('console', -0.37, 0, 2.2, 90),
    F('mirror', -0.537, 1.5, 2.2, 90, 0),
    F('vase', -0.4, 0.78, 1.9, 0, 0),
    F('coatStand', -0.33, 0, 4.6, 100),
    F('rug', 0.4, 0, 2.6, 0, 2, '#b8a6a0'),
    F('pendant', 0.4, CEIL0, 2.6, 0, 0),
    // ---------------------------------------------------------------- cloakroom
    F('toilet', 3.3, 0, 3.6, 0),
    F('basin', 4.4, 0, 3.485, 0, 0),
    F('mirror', 4.4, 1.5, 3.263, 0, 0),
    // ---------------------------------------------------------------- utility
    F('baseUnit', 4.63, 0, 0.45, -90, 0, '#7f9488'),
    F('sinkUnit', 4.63, 0, 1.15, -90, 1, '#7f9488'),
    F('washer', 4.63, 0, 1.85, -90, 0),
    F('washer', 4.63, 0, 2.45, -90, 1),
    F('tallUnit', 4.0, 0, 2.83, 180, 0, '#7f9488'),
    F('coatStand', 2.8, 0, 2.8),
    // ---------------------------------------------------------------- kitchen
    F('baseUnit', 2.64, 0, -4.63, 0, 2),
    F('sinkUnit', 3.34, 0, -4.63, 0, 0),
    F('baseUnit', 4.04, 0, -4.63, 0, 1),
    F('baseUnit', 4.64, 0, -4.63, 0, 0),
    F('wallUnit', 2.64, 1.9, -4.937, 0, 1),
    F('wallUnit', 4.64, 1.9, -4.937, 0, 0),
    F('fridge', 4.61, 0, -0.76, -90, 0),
    F('tallUnit', 4.63, 0, -1.36, -90),
    F('cooker', 4.63, 0, -1.96, -90, 0),
    F('cookerHood', 4.937, 2.0, -1.96, -90, 0),
    F('baseUnit', 4.63, 0, -2.56, -90, 0),
    F('baseUnit', 4.63, 0, -3.16, -90, 1),
    F('baseUnit', 4.63, 0, -3.76, -90, 0),
    F('island', 2.3, 0, -2.6, -90),
    F('barStool', 1.55, 0, -3.15, 90, 1, '#55534f'),
    F('barStool', 1.55, 0, -2.6, 90, 1, '#55534f'),
    F('barStool', 1.55, 0, -2.05, 90, 1, '#55534f'),
    F('pendant', 2.3, CEIL0, -3.0, 0, 2, '#363533'),
    F('pendant', 2.3, CEIL0, -2.2, 0, 2, '#363533'),
    F('diningTable', -3.0, 0, -2.6, 0, 0),
    F('diningChair', -3.55, 0, -3.25, 0, 1, '#c9b79c'),
    F('diningChair', -3.0, 0, -3.25, 0, 1, '#c9b79c'),
    F('diningChair', -2.45, 0, -3.25, 0, 1, '#c9b79c'),
    F('diningChair', -3.55, 0, -1.95, 180, 1, '#c9b79c'),
    F('diningChair', -3.0, 0, -1.95, 180, 1, '#c9b79c'),
    F('diningChair', -2.45, 0, -1.95, 180, 1, '#c9b79c'),
    F('diningChair', -4.15, 0, -2.6, 90, 0),
    F('diningChair', -1.85, 0, -2.6, -90, 0),
    F('pendant', -3.4, CEIL0, -2.6, 0, 0),
    F('pendant', -2.6, CEIL0, -2.6, 0, 0),
    F('sideboard', -4.715, 0, -0.6, 90),
    F('vase', -4.7, 0.78, -0.3, 0, 1),
    F('artwork', -4.937, 1.6, -0.6, 90, 3),
    F('plant', -1.8, 0, -4.5, 0, 1),
    F('plant', -4.5, 0, -4.5, 0, 0),
    // ---------------------------------------------------------------- landing
    F('rug', 0.9, UP, 2.8, 0, 2, '#a9b39a'),
    F('artwork', 0.463, UP + 1.5, 2.6, 90, 4),
    F('pendant', 0.9, UP + CEIL0, -0.5, 0, 0),
    F('plant', -1.1, UP, -0.5, 0, 0),
    // ---------------------------------------------------------------- main bedroom
    F('bed', -0.735, UP, 3.2, -90, 2),
    F('bedside', 0.14, UP, 2.125, -90, 0),
    F('bedside', 0.14, UP, 4.275, -90, 0),
    F('tableLamp', 0.14, UP + 0.52, 2.125, -90, 0),
    F('tableLamp', 0.14, UP + 0.52, 4.275, -90, 0),
    F('wardrobe', -4.0, UP, 2.16, 0, 1),
    F('drawers', -1.6, UP, 0.285, 0),
    F('armchair', -4.3, UP, 4.3, 135, 1, '#9aabb5'),
    F('rug', -1.3, UP, 3.2, 90, 1, '#cdbb9c'),
    F('curtains', -2.75, UP + 1.2, 4.937, 180, 0, '#c9b79c'),
    F('pendant', -2.2, UP + CEIL0, 3.2, 0, 1),
    // ---------------------------------------------------------------- en-suite
    F('shower', -4.49, UP, 0.51, 0, 1),
    F('toilet', -4.4, UP, 1.4, 180),
    F('basin', -3.4, UP, 0.285, 0, 0),
    F('mirror', -3.4, UP + 1.7, 0.063, 0, 1),
    F('towelRail', -3.4, UP + 1.1, 1.737, 180, 0),
    // ---------------------------------------------------------------- bedroom 2
    F('bed', -2.51, UP, -2.6, -90, 1, '#9aabb5'),
    F('bedside', -1.66, UP, -3.575, -90, 1, '#f2f1ec'),
    F('bedside', -1.66, UP, -1.625, -90, 1, '#f2f1ec'),
    F('tableLamp', -1.66, UP + 0.52, -3.575, -90, 1),
    F('wardrobe', -4.0, UP, -0.36, 180, 0),
    F('desk', -3.25, UP, -4.64, 0, 1, '#f2f1ec'),
    F('officeChair', -3.25, UP, -4.1, 180),
    F('curtains', -3.25, UP + 1.2, -4.937, 0, 1, '#dfe6e6'),
    F('pendant', -3.2, UP + CEIL0, -2.6, 0, 0),
    // ---------------------------------------------------------------- family bathroom
    F('bath', -0.965, UP, -4.09, 90),
    F('shower', 0.69, UP, -4.49, -90, 0),
    F('toilet', 0.8, UP, -3.0, -90),
    F('basin', 0.905, UP, -2.0, -90, 1),
    F('mirror', 1.137, UP + 1.5, -2.0, -90, 0),
    F('towelRail', -1.337, UP + 1.1, -2.4, 90, 0),
    // ---------------------------------------------------------------- bedroom 3
    F('bed', 2.31, UP, -3.0, 90, 1, '#a9b39a'),
    F('bedside', 1.46, UP, -3.95, 90, 0),
    F('bedside', 1.46, UP, -2.05, 90, 0),
    F('tableLamp', 1.46, UP + 0.52, -2.05, 90, 0),
    F('wardrobe', 4.1, UP, 0.64, 180, 0),
    F('drawers', 4.715, UP, -0.2, -90, 1, '#efebe3'),
    F('curtains', 2.9, UP + 1.2, -4.937, 0, 0, '#a9b39a'),
    F('pendant', 3.0, UP + CEIL0, -2.6, 0, 2),
    // ---------------------------------------------------------------- bedroom 4
    F('bed', 4.3, UP, 2.085, 0, 0, '#e2c3b6'),
    F('bedside', 3.55, UP, 1.26, 0, 1, '#f2f1ec'),
    F('desk', 2.76, UP, 2.4, 90, 0),
    F('officeChair', 3.3, UP, 2.4, -90, 0, '#b9826a'),
    F('bookcase', 2.63, UP, 3.47, 90, 1, '#f2f1ec'),
    F('curtains', 3.7, UP + 1.2, 4.937, 180, 0, '#e2c3b6'),
    F('pendant', 3.7, UP + CEIL0, 3.0, 0, 0),
  ];
}
