export interface VehicleIllustration {
  src: string;
  alt: string;
  label: string;
}

function normalizeVehicleType(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function trailerIllustration(type?: string | null): VehicleIllustration {
  const normalized = normalizeVehicleType(type);

  if (/\b(citerne|tanker|tank)\b/.test(normalized)) {
    return {
      src: '/images/european-trailer-tanker-placeholder.svg',
      alt: 'Illustration indicative d’une semi-remorque citerne européenne',
      label: 'Citerne',
    };
  }
  if (/\b(plateau|flat ?bed)\b/.test(normalized)) {
    return {
      src: '/images/european-trailer-flatbed-placeholder.svg',
      alt: 'Illustration indicative d’une semi-remorque plateau européenne',
      label: 'Plateau',
    };
  }
  if (/\b(porte ?conteneur|container|intermodal)\b/.test(normalized)) {
    return {
      src: '/images/european-trailer-container-placeholder.svg',
      alt: 'Illustration indicative d’une semi-remorque porte-conteneur européenne',
      label: 'Porte-conteneur',
    };
  }
  if (/\b(frigo|reefer|refrigerated|frigorifique)\b/.test(normalized)) {
    return {
      src: '/images/european-trailer-reefer-placeholder.svg',
      alt: 'Illustration indicative d’une semi-remorque frigorifique européenne',
      label: 'Frigorifique',
    };
  }

  return {
    src: '/images/european-truck-trailer-placeholder.svg',
    alt: 'Illustration indicative d’une semi-remorque fourgon européenne',
    label: 'Semi-remorque',
  };
}

export function getVehicleIllustration(
  vehicleType?: string | null,
  trailerType?: string | null,
  hasVehicle = Boolean(vehicleType),
): VehicleIllustration {
  if (!hasVehicle && trailerType) {
    return trailerIllustration(trailerType);
  }

  const normalized = normalizeVehicleType(vehicleType);
  const shortTruck = /\b(short|court|courte|rigid|rigide|porteur|medium|light|leger|fourgon|urbain|city)\b/.test(normalized)
    || /\b(3[,. ]?5|7[,. ]?5)\s*t\b/.test(normalized);

  return shortTruck
    ? {
        src: '/images/european-truck-short-placeholder.svg',
        alt: 'Illustration indicative d’un camion porteur européen compact',
        label: 'Camion porteur compact',
      }
    : {
        src: '/images/european-truck-placeholder.svg',
        alt: 'Illustration indicative d’un camion porteur européen long',
        label: 'Camion porteur long',
      };
}
