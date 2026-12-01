/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum SurfaceType {
  Floor = 'Floor',
  Wall = 'Wall'
}

export enum Unit {
  Feet = 'FT',
  Meters = 'M'
}

export interface TileSizeOption {
  id: string;
  name: string;
  widthInches: number;
  lengthInches: number;
  coveragePerBoxSqFt: number; // typical coverage per box
  piecesPerBox: number;
}

export interface GroutGapOption {
  id: string;
  name: string;
  valueInches: number;
}

export interface RoomEstimate {
  id: string;
  roomName: string;
  surfaceType: SurfaceType;
  unit: Unit;
  length: number;
  width: number;
  tileSizeId: string;
  groutGapId: string;
  wastagePercent: number; // e.g. 10
  pricePerSqFt: number; // customized or default
  createdAt: string;
}

export interface PortfolioItem {
  id: string;
  title: string;
  location: string;
  category: string;
  imageUrl: string;
  description: string;
  specs: string;
}
