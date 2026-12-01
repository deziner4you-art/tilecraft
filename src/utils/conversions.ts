import { MeasurementUnit } from '../tileModuleTypes';

export const convertToMM = (value: number, fromUnit: MeasurementUnit): number => {
  switch (fromUnit) {
    case 'cm': return value * 10;
    case 'inches': return value * 25.4;
    case 'feet': return value * 304.8;
    case 'mm':
    default:
      return value;
  }
};

export const convertFromMM = (valueInMM: number, toUnit: MeasurementUnit): number => {
  switch (toUnit) {
    case 'cm': return valueInMM / 10;
    case 'inches': return valueInMM / 25.4;
    case 'feet': return valueInMM / 304.8;
    case 'mm':
    default:
      return valueInMM;
  }
};

export const formatUnit = (valueInMM: number, unit: MeasurementUnit): string => {
  const val = convertFromMM(valueInMM, unit);
  // format with max 2 decimals if needed
  return `${Number.isInteger(val) ? val : val.toFixed(2)} ${unit}`;
};

export const generateId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};
