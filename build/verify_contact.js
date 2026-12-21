const MESSAGES_SHEET_NODE = 'Get row(s) in sheet';
const SEMANTIC_ROUTER_NODE = 'Semantic Field Parser';

const SINGAPORE_COUNTRY_CODE = '65';
const SINGAPORE_LOCAL_PHONE_LENGTH = 8;
const SINGAPORE_LOCAL_PREFIXES = new Set(['6', '8', '9']);

/**
 * Normalizes a delivery ID for case-insensitive, whitespace-tolerant matching.
 */
function normalizeDeliveryId(value) {
  if (typeof value !== 'string') return '';

  return value.trim().toUpperCase();
}

/**
 * Normalizes an email address for case-insensitive matching.
 */
function normalizeEmail(value) {
  if (typeof value !== 'string') return '';

  return value.trim().toLowerCase();
}

/**
 * Normalizes a phone number to digits only, prepending Singapore's country
 * code when given an 8-digit local number so "+65 8555 0110" and "85550110" match.
 */
function normalizePhone(value) {
  if (typeof value !== 'string') return '';

  const digits = value.replace(/\D/g, '');

  if (digits.length === 0) return '';

  const isLocalSingaporeNumber =
    digits.length === SINGAPORE_LOCAL_PHONE_LENGTH &&
    SINGAPORE_LOCAL_PREFIXES.has(digits[0]);

  if (isLocalSingaporeNumber) {
    return `${SINGAPORE_COUNTRY_CODE}${digits}`;
  }

  return digits;
}

function isEmailContact(contact) {
  return contact.includes('@');
}

function buildResult({ verified, deliveryId, recordFound, matchType, reason }) {
  return {
    verified,
    delivery_id: deliveryId || null,
    record_found: recordFound,
    match_type: matchType,
    reason,
  };
}

/**
 * Verifies whether the supplied contact (phone or email) matches the recipient
 * on the matching delivery record from deliveries_lookup.csv.
 */
function verifyContact(deliveryId, contact, records) {
  const normalizedDeliveryId = normalizeDeliveryId(deliveryId);

  if (!normalizedDeliveryId) {
    return buildResult({
      verified: false,
      deliveryId: null,
      recordFound: false,
      matchType: null,
      reason: 'missing_delivery_id',
    });
  }

  const trimmedContact = typeof contact === 'string' ? contact.trim() : '';

  if (!trimmedContact) {
    return buildResult({
      verified: false,
      deliveryId: normalizedDeliveryId,
      recordFound: false,
      matchType: null,
      reason: 'missing_contact',
    });
  }

  const record = records.find(
    (row) => normalizeDeliveryId(row.delivery_id) === normalizedDeliveryId,
  );

  if (!record) {
    return buildResult({
      verified: false,
      deliveryId: normalizedDeliveryId,
      recordFound: false,
      matchType: null,
      reason: 'delivery_not_found',
    });
  }

  if (isEmailContact(trimmedContact)) {
    const recordEmail = normalizeEmail(record.recipient_email);
    const isEmailMatch =
      recordEmail !== '' && normalizeEmail(trimmedContact) === recordEmail;

    if (isEmailMatch) {
      return buildResult({
        verified: true,
        deliveryId: normalizedDeliveryId,
        recordFound: true,
        matchType: 'email',
        reason: 'matched',
      });
    }

    return buildResult({
      verified: false,
      deliveryId: normalizedDeliveryId,
      recordFound: true,
      matchType: null,
      reason: 'contact_mismatch',
    });
  }

  const normalizedInputPhone = normalizePhone(trimmedContact);
  const normalizedRecordPhone = normalizePhone(record.recipient_phone);
  const isPhoneMatch =
    normalizedInputPhone !== '' &&
    normalizedRecordPhone !== '' &&
    normalizedInputPhone === normalizedRecordPhone;

  if (isPhoneMatch) {
    return buildResult({
      verified: true,
      deliveryId: normalizedDeliveryId,
      recordFound: true,
      matchType: 'phone',
      reason: 'matched',
    });
  }

  return buildResult({
    verified: false,
    deliveryId: normalizedDeliveryId,
    recordFound: true,
    matchType: null,
    reason: 'contact_mismatch',
  });
}

/**
 * Safely reads the paired JSON item for the given input index from an upstream
 * n8n node, returning null if that node did not execute or has no paired item.
 */
function readPairedNodeJson(nodeName, itemIndex) {
  try {
    return $(nodeName).itemMatching(itemIndex)?.json ?? null;
  } catch {
    return null;
  }
}

/**
 * Verifies a single incoming delivery-lookup item against its paired message
 * and semantic parser output while preserving n8n item linking.
 */
function verifyInputItem(item, itemIndex) {
  const routerJson = readPairedNodeJson(SEMANTIC_ROUTER_NODE, itemIndex);
  const messageRow = readPairedNodeJson(MESSAGES_SHEET_NODE, itemIndex);

  const deliveryId = routerJson?.output?.delivery_id ?? null;
  const contact = messageRow?.sender_contact ?? null;
  const deliveryRecords = item?.json ? [item.json] : [];

  const result = verifyContact(deliveryId, contact, deliveryRecords);

  return {
    json: result,
    pairedItem: { item: itemIndex },
  };
}

// --- n8n Code Node Entrypoint (Mode: Run Once for All Items) ---

return $input.all().map(verifyInputItem);
