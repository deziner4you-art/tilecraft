/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TileSizeOption, GroutGapOption, Unit, SurfaceType } from './types';

export interface CalculationResult {
  roomAreaSqFt: number;
  roomAreaSqM: number;
  bufferAreaSqFt: number;
  bufferAreaSqM: number;
  totalAreaWithWastageSqFt: number;
  totalAreaWithWastageSqM: number;
  singleTileAreaSqFt: number;
  individualTilesCount: number;
  boxesNeeded: number;
  totalCost: number;
}

export function calculateEstimate(params: {
  unit: Unit;
  length: number;
  width: number;
  tileSize: TileSizeOption;
  groutGap: GroutGapOption;
  wastagePercent: number;
  pricePerSqFt: number;
  customSqFtPerBox?: number;
}): CalculationResult {
  const { unit, length, width, tileSize, groutGap, wastagePercent, pricePerSqFt, customSqFtPerBox } = params;

  // 1. Calculate room area
  let roomAreaSqFt = 0;
  let roomAreaSqM = 0;

  if (unit === Unit.Feet) {
    roomAreaSqFt = length * width;
    roomAreaSqM = roomAreaSqFt / 10.7639;
  } else {
    roomAreaSqM = length * width;
    roomAreaSqFt = roomAreaSqM * 10.7639;
  }

  // 2. Calculate wastage buffer
  const bufferAreaSqFt = roomAreaSqFt * (wastagePercent / 100);
  const bufferAreaSqM = roomAreaSqM * (wastagePercent / 100);

  const totalAreaWithWastageSqFt = roomAreaSqFt + bufferAreaSqFt;
  const totalAreaWithWastageSqM = roomAreaSqM + bufferAreaSqM;

  // 3. Tile Area including grout gap
  // Dimensions in inches
  const effWidthInches = tileSize.widthInches + groutGap.valueInches;
  const effLengthInches = tileSize.lengthInches + groutGap.valueInches;
  const singleTileAreaSqIn = effWidthInches * effLengthInches;
  const singleTileAreaSqFt = singleTileAreaSqIn / 144;

  // 4. Individual Tiles Count
  const individualTilesCount = Math.ceil(totalAreaWithWastageSqFt / singleTileAreaSqFt);

  // 5. Boxes needed
  const sqFtPerBox = customSqFtPerBox || tileSize.coveragePerBoxSqFt;
  const boxesNeeded = Math.ceil(totalAreaWithWastageSqFt / sqFtPerBox);

  // 6. Cost Estimation
  // Cost is calculated based on total square footage (including wastage) * price per sq ft
  const totalCost = totalAreaWithWastageSqFt * pricePerSqFt;

  return {
    roomAreaSqFt,
    roomAreaSqM,
    bufferAreaSqFt,
    bufferAreaSqM,
    totalAreaWithWastageSqFt,
    totalAreaWithWastageSqM,
    singleTileAreaSqFt,
    individualTilesCount,
    boxesNeeded,
    totalCost,
  };
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number, decimals = 1): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}
