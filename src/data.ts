/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TileSizeOption, GroutGapOption, PortfolioItem } from './types';

export const TILE_SIZES: TileSizeOption[] = [
  {
    id: '12x12',
    name: '12" x 12"',
    widthInches: 12,
    lengthInches: 12,
    coveragePerBoxSqFt: 10,
    piecesPerBox: 10
  },
  {
    id: '24x24',
    name: '24" x 24"',
    widthInches: 24,
    lengthInches: 24,
    coveragePerBoxSqFt: 16,
    piecesPerBox: 4
  },
  {
    id: '6x24',
    name: '6" x 24"',
    widthInches: 6,
    lengthInches: 24,
    coveragePerBoxSqFt: 10,
    piecesPerBox: 10
  },
  {
    id: '24x48',
    name: '24" x 48"',
    widthInches: 24,
    lengthInches: 48,
    coveragePerBoxSqFt: 16,
    piecesPerBox: 2
  },
  {
    id: '12x24',
    name: '12" x 24"',
    widthInches: 12,
    lengthInches: 24,
    coveragePerBoxSqFt: 16,
    piecesPerBox: 8
  },
  {
    id: '3x6',
    name: '3" x 6" Subway',
    widthInches: 3,
    lengthInches: 6,
    coveragePerBoxSqFt: 5,
    piecesPerBox: 40
  }
];

export const GROUT_GAPS: GroutGapOption[] = [
  { id: '1/16', name: '1/16"', valueInches: 0.0625 },
  { id: '1/8', name: '1/8"', valueInches: 0.125 },
  { id: '3/16', name: '3/16"', valueInches: 0.1875 },
  { id: '1/4', name: '1/4"', valueInches: 0.25 }
];

export const PORTFOLIO_PROJECTS: PortfolioItem[] = [
  {
    id: 'proj1',
    title: 'The Master Suite Oasis',
    location: 'Beverly Hills, CA',
    category: 'Bathroom',
    imageUrl: 'https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=800&q=80',
    description: 'A luxurious walk-in shower and spa-bathroom lined with premium 24" x 48" polished porcelain calacatta tiles. Includes dynamic floor-to-ceiling alignment and zero-entry linear drain integration.',
    specs: '24" x 48" Calacatta Gold Porcelain, 1/16" Minimal Grout Joints'
  },
  {
    id: 'proj2',
    title: 'Modern Culinary Hearth',
    location: 'Austin, TX',
    category: 'Kitchen',
    imageUrl: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=800&q=80',
    description: 'Sophisticated kitchen renovation featuring a herringbone pattern backsplash using 3" x 6" matte subway tiles paired with deep charcoal grout for striking visual interest and contrast.',
    specs: '3" x 6" Obsidian Matte Subway, 1/8" Charcoal Grout'
  },
  {
    id: 'proj3',
    title: 'Minimalist Terrace Deck',
    location: 'Miami, FL',
    category: 'Floor / Terrace',
    imageUrl: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=800&q=80',
    description: 'An expansive outdoor entertainment terrace covered in textured 24" x 24" slip-resistant slate grey quartz tiles. Designed for heavy foot traffic and continuous high-temperature exposure.',
    specs: '24" x 24" Slate Quartz, 3/16" Weather-Sealed Grout'
  },
  {
    id: 'proj4',
    title: 'Industrial Lobby Wall',
    location: 'Brooklyn, NY',
    category: 'Wall / Accent',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    description: 'A striking 20-foot feature wall utilizing stacked 6" x 24" timber-look ceramic tiles to create warmth and acoustic diffusion inside a modern luxury loft entrance lobby.',
    specs: '6" x 24" Walnut Timber Ceramic, 1/16" Dark Brown Grout'
  }
];
