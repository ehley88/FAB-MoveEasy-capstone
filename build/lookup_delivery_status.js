const DELIVERIES_SHEET_NODE = 'Get Deliveries Sheet';

const STATUS_LABELS = Object.freeze({
  delivered: 'delivered',
  out_for_delivery: 'out for delivery',
  at_depot: 'at the depot',
  delivery_attempt_failed: 'delivery attempt failed',
});

/**
 * Normalizes a delivery ID for case-insensitive, whitespace-tolerant matching.
 */
function normalizeDeliveryId(value) {
  if (typeof value !== 'string') return '';

  return value.trim().toUpperCase();
}

/**
 * Extracts a delivery_id from either a plain string, a JSON string, or an
 * object passed by an n8n AI Agent Code Tool.
 */
function extractDeliveryId(input) {
  if (typeof input === 'object' && input !== null) {
    return normalizeDeliveryId(input.delivery_id);
  }

  if (typeof input !== 'string') return '';

  const trimmed = input.trim();

  if (!trimmed.startsWith('{')) return normalizeDeliveryId(trimmed);

  try {
    const parsed = JSON.parse(trimmed);

    return normalizeDeliveryId(parsed?.delivery_id);
  } catch {
    return normalizeDeliveryId(trimmed);
  }
}

/**
 * Builds the whitelisted response payload. Only delivery_id and status fields
 * are ever included so recipient and package PII cannot leave this boundary.
 */
function buildResult({ found, deliveryId, status, statusLabel, reason }) {
  return {
    found,
    delivery_id: deliveryId || null,
    status,
    status_label: statusLabel,
    reason,
  };
}

/**
 * Restricted version of lookup_delivery(delivery_id) for unverified contacts.
 * Returns only the delivery status from deliveries_lookup.csv and strips all
 * recipient, package, payment, and timestamp fields.
 */
function lookupDeliveryStatus(deliveryId, records) {
  const normalizedDeliveryId = normalizeDeliveryId(deliveryId);

  if (!normalizedDeliveryId) {
    return buildResult({
      found: false,
      deliveryId: null,
      status: null,
      statusLabel: null,
      reason: 'missing_delivery_id',
    });
  }

  const record = records.find(
    (row) => normalizeDeliveryId(row.delivery_id) === normalizedDeliveryId,
  );

  if (!record) {
    return buildResult({
      found: false,
      deliveryId: normalizedDeliveryId,
      status: null,
      statusLabel: null,
      reason: 'delivery_not_found',
    });
  }

  const rawStatus =
    typeof record.status === 'string' ? record.status.trim().toLowerCase() : '';
  const statusLabel = STATUS_LABELS[rawStatus] ?? null;

  if (!statusLabel) {
    return buildResult({
      found: true,
      deliveryId: normalizedDeliveryId,
      status: 'unknown',
      statusLabel: 'status unavailable',
      reason: 'unrecognized_status',
    });
  }

  return buildResult({
    found: true,
    deliveryId: normalizedDeliveryId,
    status: rawStatus,
    statusLabel,
    reason: 'ok',
  });
}

/**
 * Reads delivery rows from the upstream deliveries_lookup.csv sheet node.
 */
function loadDeliveryRecords() {
  try {
    return $(DELIVERIES_SHEET_NODE)
      .all()
      .map((item) => item.json);
  } catch (error) {
    throw new Error(
      `Failed to read delivery records from node "${DELIVERIES_SHEET_NODE}": ${error.message}`,
      { cause: error },
    );
  }
}

// --- n8n Code Tool Entrypoint ---
// Tool Name: lookup_delivery_status
// Tool Description: Look up the current delivery status for a single delivery_id (e.g. D2026000483). Returns status only.

const deliveryId = extractDeliveryId(query);
const deliveryRecords = loadDeliveryRecords();
const result = lookupDeliveryStatus(deliveryId, deliveryRecords);

return JSON.stringify(result);
