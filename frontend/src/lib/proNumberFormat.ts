export interface ProFormatCarrier {
  name: string;
  proNumberPrefix?: string | null;
  proNumberMinLength?: number | null;
  proNumberMaxLength?: number | null;
  proNumberNumericOnly?: boolean | null;
}

// Describes the carrier's known PRO number shape for helper text under the field.
export function describeProFormat(carrier: ProFormatCarrier): string | null {
  const parts: string[] = [];
  if (carrier.proNumberPrefix) parts.push(`commencent par « ${carrier.proNumberPrefix} »`);
  if (carrier.proNumberMinLength && carrier.proNumberMaxLength) {
    parts.push(`comptent ${carrier.proNumberMinLength} à ${carrier.proNumberMaxLength} caractères`);
  } else if (carrier.proNumberMaxLength) {
    parts.push(`comptent au plus ${carrier.proNumberMaxLength} caractères`);
  } else if (carrier.proNumberMinLength) {
    parts.push(`comptent au moins ${carrier.proNumberMinLength} caractères`);
  }
  if (carrier.proNumberNumericOnly) parts.push('ne contiennent que des chiffres');
  if (parts.length === 0) return null;
  return `${carrier.name} : les numéros PRO ${parts.join(' et ')}.`;
}

// Non-blocking check — a stale/wrong hint must never prevent a real PRO number
// from being saved, so this only ever produces a warning, never an error.
export function checkProFormat(proNumber: string, carrier: ProFormatCarrier): string | null {
  if (!proNumber) return null;
  if (carrier.proNumberMaxLength && proNumber.length > carrier.proNumberMaxLength) {
    return `Plus long que les ${carrier.proNumberMaxLength} caractères habituels de ${carrier.name} : vérifiez.`;
  }
  if (carrier.proNumberMinLength && proNumber.length < carrier.proNumberMinLength) {
    return `Plus court que les ${carrier.proNumberMinLength} caractères habituels de ${carrier.name} : vérifiez.`;
  }
  if (carrier.proNumberNumericOnly && !/^\d+$/.test(proNumber)) {
    return `${carrier.name} : les numéros PRO ne contiennent généralement que des chiffres : vérifiez.`;
  }
  return null;
}
